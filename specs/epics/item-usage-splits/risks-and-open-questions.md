# Risks & Open Questions — item-usage-splits

| Risk | Mitigation |
|---|---|
| Concurrent edits of the same `use` move | Partial unique index `kitchen_stock_moves_revises_uq` and `kitchen_stock_moves_reverses_uq` plus `item.version` guard guarantee at most one edit succeeds; the loser gets `409 already_reversed`. |
| Editing a `use` move that emptied an item (`state = 'used_up'`) | `restockStatements` wakes `used_up`/`wasted` to `active` at `expectedVersion + 1`, and `restoredItem()` validates and prices the replacement use against the restored stock and cost. |
| Editing an approved ask's `use` move (`via = 'ask'`) | `editUse` repoints `kitchen_asks.move_id` and `txn_id` to the revised move/txn in the same batch so a later undo still reverses the ask cleanly. |
| Bundle size regression on `/money` (`239 kB` ceiling) in IU3 | `EditUseSheet` will be dynamically imported (`next/dynamic` with `ssr: false`) when opened from `CanvasMoney`. |
| Item History clutter from append-only edit reversals | `historyRows` hides superseded moves (`replacedBy != null`) and their edit-reversals while preserving user-initiated undos. |
