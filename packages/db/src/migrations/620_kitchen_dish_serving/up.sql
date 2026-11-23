-- 620_kitchen_dish_serving: how a dish is served, so it can be claimed in any amount.
--
-- Context: kitchen
-- Epic: cookpool-masala (TM-10) — a dish is served by a measure (portion, bowl,
--       plate, piece or grams) and people say how much of it they had (design §9).
--
-- Design rules:
--   * Additive: two columns on kitchen_dishes; nothing else changes.
--   * A dish still counts in whole steps (portions_half and the shares'
--     portions_half): the money split is unchanged. serving_word says what a
--     step is of, and serving_per_half_milli how much of it one step is, in
--     thousandths: 500 for half a portion, bowl or plate; 1000 for one piece;
--     50000 for 50 g.
--   * Every dish cooked before this reads as half portions, as it always did.

ALTER TABLE kitchen_dishes ADD COLUMN serving_word TEXT NOT NULL DEFAULT 'portion'
  CHECK (serving_word IN ('portion', 'bowl', 'plate', 'piece', 'g'));
ALTER TABLE kitchen_dishes ADD COLUMN serving_per_half_milli INTEGER NOT NULL DEFAULT 500
  CHECK (serving_per_half_milli > 0);
