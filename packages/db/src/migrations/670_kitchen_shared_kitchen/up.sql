-- 670_kitchen_shared_kitchen: item tags, why a line is on the shopping list,
-- and a use of someone else's item as a run that goes to SplitEco.
--
-- Context: kitchen
-- Epic: cookpool-shared-kitchen (KS-4, design "Money rules") — the Pantry
--       shows each item's tag; a use of an item bought by someone else posts
--       ONE finalized expense, through the same undo window, sweep and
--       idempotency as SX-6's runs; an item that runs low after a use joins
--       the kitchen's shopping list with its last price.
--
-- Design rules:
--   * kitchen_items.tag: one of the prototype's tags, or NULL. The category,
--     note, use-by (expires_on), buyer (paid_by) and price columns already
--     exist; the Pantry's six categories are read from name and category by
--     a pure function (contracts), so nothing is backfilled.
--   * kitchen_shopping_items.reason / last_price_minor / currency: why a line
--     was added for you ("Running low in pantry") and what it cost last time;
--     NULL on a line someone added by hand.
--   * kitchen_runs.kind gains 'use': the run of one `use` transaction, id
--     `txn_…`, source_id the transaction's UUID. SQLite cannot change a CHECK
--     in place, so the table is rebuilt (same columns, defaults, indexes):
--     created under a temporary name, rows copied (INSERT OR IGNORE, so a
--     rerun before the DROP is harmless), the old table dropped, the new one
--     renamed and its indexes re-created. Nothing references kitchen_runs.
--     A failure between the DROP and the RENAME is fixed by running the
--     RENAME by hand (runbook).

ALTER TABLE kitchen_items ADD COLUMN tag TEXT
  CHECK (tag IS NULL OR tag IN ('Breakfast', 'Dinner', 'Urgent', 'Organic', 'Shared', 'Cooked Dish'));

ALTER TABLE kitchen_shopping_items ADD COLUMN reason TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 1 AND 80);
ALTER TABLE kitchen_shopping_items ADD COLUMN last_price_minor INTEGER CHECK (last_price_minor IS NULL OR last_price_minor >= 0);
ALTER TABLE kitchen_shopping_items ADD COLUMN currency TEXT CHECK (currency IS NULL OR length(currency) = 3);

CREATE TABLE IF NOT EXISTS kitchen_runs_next (
  org_id               TEXT NOT NULL,
  id                   TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 100),
  kind                 TEXT NOT NULL CHECK (kind IN ('dish', 'purchase', 'use')),
  source_id            TEXT NOT NULL,
  started_by           TEXT NOT NULL,
  state                TEXT NOT NULL
                       CHECK (state IN ('open', 'pending', 'sending', 'sent', 'changed', 'canceled', 'deleted', 'empty')),
  closed_by            TEXT,
  closes_at            TEXT,
  reopened_at          TEXT,
  version              INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  synced_version       INTEGER NOT NULL DEFAULT 0 CHECK (synced_version >= 0),
  delete_wanted        INTEGER NOT NULL DEFAULT 0 CHECK (delete_wanted IN (0, 1)),
  spliteco_expense_id  TEXT,
  spliteco_updated_at  TEXT,
  spliteco_updated_by  TEXT,
  attempts             INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at      TEXT,
  last_error           TEXT,
  lease_until          TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  PRIMARY KEY (org_id, id)
);

INSERT OR IGNORE INTO kitchen_runs_next (
  org_id, id, kind, source_id, started_by, state, closed_by, closes_at, reopened_at, version, synced_version,
  delete_wanted, spliteco_expense_id, spliteco_updated_at, spliteco_updated_by, attempts, next_attempt_at,
  last_error, lease_until, created_at, updated_at
)
SELECT
  org_id, id, kind, source_id, started_by, state, closed_by, closes_at, reopened_at, version, synced_version,
  delete_wanted, spliteco_expense_id, spliteco_updated_at, spliteco_updated_by, attempts, next_attempt_at,
  last_error, lease_until, created_at, updated_at
FROM kitchen_runs;

DROP TABLE IF EXISTS kitchen_runs;

ALTER TABLE kitchen_runs_next RENAME TO kitchen_runs;

CREATE INDEX IF NOT EXISTS kitchen_runs_source_idx ON kitchen_runs (kind, source_id);
CREATE INDEX IF NOT EXISTS kitchen_runs_due_idx ON kitchen_runs (state, next_attempt_at)
  WHERE state IN ('pending', 'sending', 'sent');
