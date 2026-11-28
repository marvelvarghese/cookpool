# Design — item-usage-splits

## 1. Data model (migration `630_kitchen_move_edits`)

Two additive nullable columns and one partial unique index on `kitchen_stock_moves`:

- `weights TEXT CHECK (weights IS NULL OR (json_valid(weights) AND json_type(weights) = 'array'))` — positive weights in `consumers`' order for uneven shares; `NULL` for equal shares and non-`use` moves.
- `revises TEXT REFERENCES kitchen_stock_moves(id)` — the `use` move an edit replaced; `NULL` for initial uses and reversals.
- `CREATE UNIQUE INDEX IF NOT EXISTS kitchen_stock_moves_revises_uq ON kitchen_stock_moves (revises) WHERE revises IS NOT NULL` — enforces at the database level that a use is edited at most once.

`kitchen_txns` already carries `revises` and its partial unique index `kitchen_txns_revises_uq` from migration `530_spliteco_ledger`.

## 2. Atomic append-only edit (`PATCH …/moves/{mov}`)

Two routes in `apps/kitchen-worker`:

- `PATCH /v1/organizations/{org}/kitchen/moves/{mov}` — requires `kitchen.item.use` (any non-viewer member) and enforces `askFirstRefusal` (`403 ask_first`) when the editor must ask first.
- `PATCH /v1/kitchen/me/moves/{mov}` — personal pantry owner only.

Both accept the same payload shape as `POST …/uses` (`quantity`, `unit` or `measure`, plus `consumers` and optional `weights` for group moves) and return `200 EditMoveResponse` (`{ item, move, txn, replaced }`).

In one D1 batch (`repo.editUse`), guarded by `item.version`:
1. If the original move posted a transaction (`originalTxn`), insert a `reversal` transaction (`reverses = originalTxn.id`, swapped splits).
2. Insert a `reversal` stock move (`reverses = original.id`) and restore `original.qtyMilli` (capped at `qty_bought_milli`) and `original.costMinor`, waking a `used_up`/`wasted` item to `active` and bumping `version` to `expectedVersion + 1`.
3. If the new use moves money (a group item where someone other than the buyer owes a share), insert the new `use` transaction (`revises = originalTxn?.id ?? null`, splits from `buildUse`, item explanation rows in `ledger_txn_items` / `ledger_txn_item_shares`).
4. Insert the new `use` move (`revises = original.id`, `consumers`, `weights`, `unit`, `label`, `via = original.via`) and subtract the new quantity/cost at `expectedVersion + 1`, bumping `version` to `expectedVersion + 2`.
5. If `original.via === 'ask'`, repoint the approved `kitchen_asks` row's `move_id` and `txn_id` to the new move and transaction so a later undo still reverses the ask cleanly.
6. Write the `kitchen.item.use_edited` event and audit entry.

Pricing and stock validation run against `restoredItem(item, original)`, so editing an item that was completely used up succeeds and finishing an item still charges the exact remaining minor units.

## 3. UI flows

- **UseSheet (`IU-1`)**: adds an `Equal | Shares` toggle when 2+ consumers are selected, with per-person share steppers and live cost preview via `buildUse({ ..., weights })`, forwarding `weights` on `logUse` and `askToUse`.
- **EditUseSheet (`IU-1`, reused in `IU-2` and `IU-3`)**: opens prefilled with a live `use` move's quantity/unit (or measure), consumers, and weights. Validates against `item.qtyLeftMilli + move.qtyMilli`, previews the new cost and per-person split, submits `PATCH …/moves/{mov}`, and invalidates pantry, ledger, and `["money"]` queries.
- **Item History (`IU-1`)**: hides internal edit-replacement reversals (moves whose `replacedBy` is set and their corresponding reversal moves) while keeping user-initiated undos visible; live `use` moves show an `Edit` action for eligible members and display uneven shares cleanly.
- **Group Activity & Person Why (`IU-2`)**: attach structured `itemUsage` metadata (`itemId`, `itemRef`, `itemName`, `moveId`, `qtyMilli`, `quantity`, `unit`, `label`, `paidBy`, `consumers`, `weights`, `editable`) on `KitchenTxn` and `PersonLine`; render food icon + item details + sharers and open `EditUseSheet`.
- **Money Group & Person (`IU-3`)**: attach `itemUsage` on `SplitecoExpenseSummary`; list item-marked splits in `CanvasMoney`'s group and person views with a dynamically imported `EditUseSheet` to stay within `/money`'s `239 kB` bundle budget.

## 4. Rejected alternatives

- **In-place `UPDATE` on `kitchen_stock_moves` and `kitchen_txns`**: rejected because Cookpool's ledger and stock history are strictly append-only by contract (`220_kitchen_ledger`, `530_spliteco_ledger`). Mutating splits in place would break auditability, concurrent-edit protection, and idempotency replay.
- **Requiring two client calls (reverse + re-use)**: rejected because a network drop between reverse and re-use would leave stock restored and balances wrong with no atomicity, and would fail on `used_up` items or concurrent usage races.
- **Editing money splits independently of item stock**: rejected because the user explicitly asked for splits to stay coupled to item usage so editing usage updates both pantry stock and every resulting split.
