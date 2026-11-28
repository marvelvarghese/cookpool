-- 630_kitchen_move_edits: a use's shares, and editing a use.
--
-- Context: kitchen
-- Epic: item-usage-splits (IU-1, design §1–§3) — a use of an item can be
--       shared unevenly (weights, one per consumer), and a use can be edited
--       afterwards: its amount and who had it. An edit is append-only, as
--       everything in the ledger is: one D1 batch writes a `reversal` move
--       that puts the old use back (and the reversal of its transaction,
--       when it moved money), then a new `use` move that `revises` the old
--       one (with its new transaction). The partial unique index on
--       `revises` means a use is edited at most once — two edits of the same
--       version cannot both land; the next edit edits the new move.
--
-- Design rules:
--   * Additive: two nullable columns and one partial index. Every existing
--     move reads as before (weights NULL: equal shares; revises NULL).
--   * weights is a JSON array of positive numbers, one per consumer (the
--     worker checks the length and the values, as it does for a use's body);
--     NULL for equal shares and for every move that is not a use.
--   * revises references the move it replaces; only a use revises a use.

ALTER TABLE kitchen_stock_moves ADD COLUMN weights TEXT
  CHECK (weights IS NULL OR (json_valid(weights) AND json_type(weights) = 'array'));

ALTER TABLE kitchen_stock_moves ADD COLUMN revises TEXT REFERENCES kitchen_stock_moves(id);

-- A use is replaced by an edit at most once.
CREATE UNIQUE INDEX IF NOT EXISTS kitchen_stock_moves_revises_uq
  ON kitchen_stock_moves (revises) WHERE revises IS NOT NULL;

-- column kitchen_stock_moves.weights: For a use shared unevenly, each consumer's weight in the order consumers names them (a JSON array of positive numbers); NULL for equal shares and for every other move (Cookpool IU-1).
-- column kitchen_stock_moves.revises: For a use written by an edit, the use it replaces (unique: a use is edited at most once); NULL otherwise (Cookpool IU-1).
