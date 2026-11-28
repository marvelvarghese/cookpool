# Implementation Plan — item-usage-splits

Sequencing: `IU-1` → `IU-2` → `IU-3`. `IU-1` lands migration `630`, the atomic move-edit API, uneven shares in `UseSheet`, and the reusable `EditUseSheet` that `IU-2` and `IU-3` mount on Group, Person, and Money surfaces.

## Milestone IU1 — Edit item usage & shares (`IU-1`)

**Done when:**
- Migration `630_kitchen_move_edits` adds `weights` and `revises` (with partial unique index) to `kitchen_stock_moves` and is registered in `packages/db/src/manifest.ts`.
- `POST …/uses` persists `weights` on `kitchen_stock_moves`; `PATCH /v1/organizations/{org}/kitchen/moves/{mov}` and `PATCH /v1/kitchen/me/moves/{mov}` atomically reverse and replace a live `use` move in one D1 batch, handling `txn ↔ no-txn` transitions, `used_up` items, `ask_first` guards, `insufficient_stock`, `already_reversed`, `stale` retry, and idempotency replay.
- `UseSheet` supports `Equal | Shares` uneven splitting with live cost preview and forwards `weights`.
- `EditUseSheet` is wired into Item History (`/pantry/[itemRef]`) so eligible members can edit any live `use` move's amount, consumers, and shares, updating stock and balances immediately.
- Typecheck, lint, unit tests, static build (within bundle budgets), and `orun` checks pass.

## Milestone IU2 — Item splits on Group & Person (`IU-2`)

**Done when:**
- `KitchenTxn` (Group Activity) and `PersonLine` (Person Why) carry structured `itemUsage` metadata for item-usage transactions.
- `/groups/[slug]` Activity and `/people/[id]` Why render item-usage rows with food icon, item name, amount used, buyer, and sharers, and open `EditUseSheet` on tap.

## Milestone IU3 — Splits on Money Group & Person (`IU-3`)

**Done when:**
- `SplitecoExpenseSummary` carries structured `itemUsage` metadata for Cookpool item-usage expenses.
- Money's Group and Person views (`CanvasMoney`) list item-usage splits with item details and edit them inline via lazy-loaded `EditUseSheet`, refreshing balances immediately and staying under `/money`'s `239 kB` JS budget.
