-- 660_kitchen_runs: a finished cook or grocery run goes to SplitEco.
--
-- Context: kitchen
-- Epic: cookpool-on-spliteco (SX-6, design §5) — a run (a dish and its
--       claims, or a grocery run's items in one kitchen) is closed by its
--       starter or after 12 idle hours, waits out a 10-minute undo window, and
--       is then posted as ONE finalized itemized expense in the kitchen's
--       SplitEco group. Cookpool edits update that expense; an edit made in
--       SplitEco stops Cookpool writing to it.
--
-- Design rules:
--   * One row per run and kitchen. `id` is the run's public id (`dsh_…` or
--     `pur_…`), the expense's sourceRef; `source_id` the dish or purchase UUID.
--     No row until a run is first closed: an open run has none.
--   * state: pending (undo window until closes_at) → sending (posting; a
--     failed attempt waits for next_attempt_at, "Waiting to send") → sent.
--     Undo returns a pending run to open (reopened_at restarts the idle
--     clock). changed: SplitEco's copy was edited or deleted there, and
--     Cookpool writes no more. canceled: the dish was canceled before it was
--     sent. deleted: the run was undone and its expense deleted. empty:
--     nothing cost anything, so nothing was sent.
--   * version counts Cookpool's edits; synced_version is the one SplitEco
--     has. A sent run with version > synced_version is PATCHed; one with
--     delete_wanted is DELETEd. Both first GET the expense and compare its
--     updatedAt/updatedBy with Cookpool's last write.
--   * lease_until: the sweep that is working on a run; another one skips it.

CREATE TABLE IF NOT EXISTS kitchen_runs (
  org_id               TEXT NOT NULL,
  id                   TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 100),
  kind                 TEXT NOT NULL CHECK (kind IN ('dish', 'purchase')),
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

CREATE INDEX IF NOT EXISTS kitchen_runs_source_idx ON kitchen_runs (kind, source_id);
CREATE INDEX IF NOT EXISTS kitchen_runs_due_idx ON kitchen_runs (state, next_attempt_at)
  WHERE state IN ('pending', 'sending', 'sent');
