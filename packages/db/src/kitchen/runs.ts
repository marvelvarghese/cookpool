import type { SqlExecutor } from "../d1/executor.js";

// Runs going to SplitEco (cookpool-on-spliteco SX-6, migration 660).
//
// A run is a dish and its claims, or a grocery run's items in one kitchen —
// or (KS-4, migration 670) one use of someone else's item: its `use`
// transaction, closed the moment it is logged. It has no row while it is open; closing it (its starter, or the sweep after
// 12 idle hours) writes one in `pending` with the end of its undo window.
// The sweep then posts it once (`sending` → `sent`), and afterwards PATCHes
// or DELETEs the same expense as Cookpool's copy changes — every write first
// checked against what Cookpool last wrote, so an edit made in SplitEco wins
// (`changed`).
//
// Every state change is ONE guarded UPDATE: it names the state it moves from,
// so a racing close, undo or sweep changes nothing and reads as `false`.

export type KitchenRunKind = "dish" | "purchase" | "use";

export type KitchenRunState = "open" | "pending" | "sending" | "sent" | "changed" | "canceled" | "deleted" | "empty";

export interface KitchenRunRecord {
  orgId: string;
  /** The run's public id (`dsh_…`, `pur_…`): the expense's sourceRef. */
  id: string;
  kind: KitchenRunKind;
  /** The dish's or the purchase's UUID. */
  sourceId: string;
  /** Who started it (`usr_…`): the cook, or who bought. SplitEco is written as them. */
  startedBy: string;
  state: KitchenRunState;
  closedBy: string | null;
  /** The end of the undo window while pending. */
  closesAt: string | null;
  reopenedAt: string | null;
  version: number;
  syncedVersion: number;
  deleteWanted: boolean;
  splitecoExpenseId: string | null;
  splitecoUpdatedAt: string | null;
  splitecoUpdatedBy: string | null;
  attempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  leaseUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CloseRunInput {
  orgId: string;
  id: string;
  kind: KitchenRunKind;
  sourceId: string;
  startedBy: string;
  closedBy: string;
  closesAt: Date;
  now: Date;
}

/** A run the sweep may close: open (no row, or undone) and idle since before the cutoff. */
export interface IdleRun {
  orgId: string;
  kind: KitchenRunKind;
  sourceId: string;
  startedBy: string;
}

/** What a sweep writes back after working on a run; only the fields named change. */
export interface RunChanges {
  state?: KitchenRunState;
  syncedVersion?: number;
  deleteWanted?: boolean;
  splitecoExpenseId?: string | null;
  splitecoUpdatedAt?: string | null;
  splitecoUpdatedBy?: string | null;
  attempts?: number;
  nextAttemptAt?: string | null;
  lastError?: string | null;
}

/** One item of a grocery run in one kitchen, as its expense lists it. */
export interface RunPurchaseLine {
  itemId: string;
  name: string;
  priceMinor: number;
  currency: string;
  paidBy: string;
  createdBy: string;
  state: string;
  createdAt: string;
}

/** A use's run (KS-4): its transaction, what was used, and who owes whom. */
export interface RunUse {
  txnId: string;
  itemName: string;
  dimension: string;
  /** What was taken, in the item's base thousandths, and the unit it was logged in. */
  qtyMilli: number;
  unit: string;
  totalMinor: number;
  currency: string;
  occurredAt: string;
  createdBy: string;
  /** Reversed in Cookpool (the use was undone). */
  reversed: boolean;
  splits: Array<{ subjectId: string; paidMinor: number; owedMinor: number }>;
}

export interface KitchenRunsRepository {
  /** A use's transaction in one kitchen, with its move and item; null when there is none. */
  useOf(orgId: string, txnId: string): Promise<RunUse | null>;
  /** A grocery run's items in one kitchen's pantry, in the order added (removed ones too). */
  purchaseLines(orgId: string, purchaseId: string): Promise<RunPurchaseLine[]>;
  get(orgId: string, id: string): Promise<KitchenRunRecord | null>;
  /** Every kitchen's run of one dish or purchase. */
  bySource(kind: KitchenRunKind, sourceId: string): Promise<KitchenRunRecord[]>;
  /** Open → pending (a row is made on the first close). False when it is not open. */
  close(input: CloseRunInput): Promise<boolean>;
  /** Pending → open. False when it is no longer pending (the window ended, or someone undid it already). */
  undo(orgId: string, id: string, now: Date): Promise<boolean>;
  /** Pending or open → canceled (the dish was canceled before it was sent). */
  cancel(orgId: string, id: string, now: Date): Promise<boolean>;
  /** A Cookpool edit: one more version for SplitEco to catch up with (runs not yet sent post the latest anyway). */
  bump(orgId: string, id: string, now: Date): Promise<void>;
  /** An item edit: one more version for the grocery run (in its kitchen) that bought it, if any. */
  bumpItemPurchase(orgId: string, itemId: string, now: Date): Promise<void>;
  /** The run was undone in Cookpool: delete its expense once it is sent. */
  wantDeleted(orgId: string, id: string, now: Date): Promise<void>;
  /** Runs with work due at `now`, oldest first: windows ended, sends due, edits and deletes to catch up. */
  due(now: Date, limit: number): Promise<KitchenRunRecord[]>;
  /** Take the run for `until`; false when another sweep holds it. */
  lease(orgId: string, id: string, now: Date, until: Date): Promise<boolean>;
  /** Write back a sweep's work and let go of the lease. */
  finish(orgId: string, id: string, changes: RunChanges, now: Date): Promise<void>;
  /** Pending → sending, once its window ended. */
  startSending(orgId: string, id: string, now: Date): Promise<boolean>;
  /** Open dishes shared with a kitchen, and grocery runs, with no change since `cutoff` (grocery runs made after `since`). */
  idle(cutoff: Date, since: Date, limit: number): Promise<IdleRun[]>;
}

type Row = Record<string, unknown>;

const COLUMNS =
  "org_id, id, kind, source_id, started_by, state, closed_by, closes_at, reopened_at, version, synced_version, delete_wanted, " +
  "spliteco_expense_id, spliteco_updated_at, spliteco_updated_by, attempts, next_attempt_at, last_error, lease_until, created_at, updated_at";

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function mapRun(row: Row): KitchenRunRecord {
  return {
    orgId: String(row.org_id),
    id: String(row.id),
    kind: row.kind as KitchenRunKind,
    sourceId: String(row.source_id),
    startedBy: String(row.started_by),
    state: row.state as KitchenRunState,
    closedBy: str(row.closed_by),
    closesAt: str(row.closes_at),
    reopenedAt: str(row.reopened_at),
    version: Number(row.version),
    syncedVersion: Number(row.synced_version),
    deleteWanted: Number(row.delete_wanted) === 1,
    splitecoExpenseId: str(row.spliteco_expense_id),
    splitecoUpdatedAt: str(row.spliteco_updated_at),
    splitecoUpdatedBy: str(row.spliteco_updated_by),
    attempts: Number(row.attempts),
    nextAttemptAt: str(row.next_attempt_at),
    lastError: str(row.last_error),
    leaseUntil: str(row.lease_until),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const CHANGE_COLUMNS: Record<keyof RunChanges, string> = {
  state: "state",
  syncedVersion: "synced_version",
  deleteWanted: "delete_wanted",
  splitecoExpenseId: "spliteco_expense_id",
  splitecoUpdatedAt: "spliteco_updated_at",
  splitecoUpdatedBy: "spliteco_updated_by",
  attempts: "attempts",
  nextAttemptAt: "next_attempt_at",
  lastError: "last_error",
};

export function createKitchenRunsRepository(executor: SqlExecutor): KitchenRunsRepository {
  return {
    async useOf(orgId, txnId) {
      const r = await executor.execute<Row>(
        `SELECT t.id AS txn_id, i.name AS item_name, i.dimension AS dimension, m.qty_milli AS qty_milli,
                COALESCE(m.unit, i.display_unit) AS unit, t.total_minor AS total_minor, t.currency AS currency,
                t.occurred_at AS occurred_at, t.created_by AS created_by,
                EXISTS (SELECT 1 FROM kitchen_txns r WHERE r.reverses = t.id) AS reversed
           FROM kitchen_txns t
           JOIN kitchen_stock_moves m ON m.txn_id = t.id AND m.kind = 'use'
           JOIN kitchen_items i ON i.id = m.item_id
          WHERE t.org_id = $1 AND t.id = $2 AND t.kind = 'use'`,
        [orgId, txnId],
      );
      const row = r.rows[0];
      if (!row) return null;
      const splits = await executor.execute<Row>(
        "SELECT subject_id, paid_minor, owed_minor FROM kitchen_txn_splits WHERE txn_id = $1 ORDER BY position",
        [txnId],
      );
      return {
        txnId: String(row.txn_id),
        itemName: String(row.item_name),
        dimension: String(row.dimension),
        qtyMilli: Number(row.qty_milli),
        unit: String(row.unit),
        totalMinor: Number(row.total_minor),
        currency: String(row.currency),
        occurredAt: String(row.occurred_at),
        createdBy: String(row.created_by),
        reversed: Number(row.reversed) === 1,
        splits: splits.rows.map((s) => ({ subjectId: String(s.subject_id), paidMinor: Number(s.paid_minor), owedMinor: Number(s.owed_minor) })),
      };
    },

    async purchaseLines(orgId, purchaseId) {
      const r = await executor.execute<Row>(
        `SELECT id, name, price_minor, currency, paid_by, created_by, state, created_at FROM kitchen_items
          WHERE org_id = $1 AND purchase_id = $2 ORDER BY created_at, idem_key`,
        [orgId, purchaseId],
      );
      return r.rows.map((row) => ({
        itemId: String(row.id),
        name: String(row.name),
        priceMinor: Number(row.price_minor),
        currency: String(row.currency),
        paidBy: String(row.paid_by),
        createdBy: String(row.created_by),
        state: String(row.state),
        createdAt: String(row.created_at),
      }));
    },

    async get(orgId, id) {
      const r = await executor.execute<Row>(`SELECT ${COLUMNS} FROM kitchen_runs WHERE org_id = $1 AND id = $2`, [orgId, id]);
      return r.rows[0] ? mapRun(r.rows[0]) : null;
    },

    async bySource(kind, sourceId) {
      const r = await executor.execute<Row>(`SELECT ${COLUMNS} FROM kitchen_runs WHERE kind = $1 AND source_id = $2`, [kind, sourceId]);
      return r.rows.map(mapRun);
    },

    async close(input) {
      const at = input.now.toISOString();
      const closes = input.closesAt.toISOString();
      const r = await executor.execute<Row>(
        `INSERT INTO kitchen_runs (org_id, id, kind, source_id, started_by, state, closed_by, closes_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $8)
         ON CONFLICT (org_id, id) DO UPDATE SET state = 'pending', closed_by = excluded.closed_by,
           closes_at = excluded.closes_at, updated_at = excluded.updated_at
         WHERE kitchen_runs.state = 'open'
         RETURNING id`,
        [input.orgId, input.id, input.kind, input.sourceId, input.startedBy, input.closedBy, closes, at],
      );
      return r.rows.length > 0;
    },

    async undo(orgId, id, now) {
      const at = now.toISOString();
      const r = await executor.execute<Row>(
        `UPDATE kitchen_runs SET state = 'open', closes_at = NULL, closed_by = NULL, reopened_at = $1, updated_at = $1
          WHERE org_id = $2 AND id = $3 AND state = 'pending' AND closes_at > $1
          RETURNING id`,
        [at, orgId, id],
      );
      return r.rows.length > 0;
    },

    async cancel(orgId, id, now) {
      const r = await executor.execute<Row>(
        `UPDATE kitchen_runs SET state = 'canceled', closes_at = NULL, updated_at = $1
          WHERE org_id = $2 AND id = $3 AND state IN ('open', 'pending') RETURNING id`,
        [now.toISOString(), orgId, id],
      );
      return r.rows.length > 0;
    },

    async bump(orgId, id, now) {
      await executor.execute(
        `UPDATE kitchen_runs SET version = version + 1, next_attempt_at = NULL, updated_at = $1
          WHERE org_id = $2 AND id = $3 AND state IN ('pending', 'sending', 'sent')`,
        [now.toISOString(), orgId, id],
      );
    },

    async bumpItemPurchase(orgId, itemId, now) {
      await executor.execute(
        `UPDATE kitchen_runs SET version = version + 1, next_attempt_at = NULL, updated_at = $1
          WHERE org_id = $2 AND kind = 'purchase' AND state IN ('pending', 'sending', 'sent')
            AND source_id = (SELECT purchase_id FROM kitchen_items WHERE id = $3 AND org_id = $2)`,
        [now.toISOString(), orgId, itemId],
      );
    },

    async wantDeleted(orgId, id, now) {
      await executor.execute(
        `UPDATE kitchen_runs SET delete_wanted = 1, next_attempt_at = NULL, updated_at = $1
          WHERE org_id = $2 AND id = $3 AND state IN ('pending', 'sending', 'sent')`,
        [now.toISOString(), orgId, id],
      );
    },

    async due(now, limit) {
      const at = now.toISOString();
      const r = await executor.execute<Row>(
        `SELECT ${COLUMNS} FROM kitchen_runs
          WHERE (lease_until IS NULL OR lease_until <= $1)
            AND (
              (state = 'pending' AND closes_at <= $1)
              OR (state = 'sending' AND (next_attempt_at IS NULL OR next_attempt_at <= $1))
              OR (state = 'sent' AND (version > synced_version OR delete_wanted = 1)
                  AND (next_attempt_at IS NULL OR next_attempt_at <= $1))
            )
          ORDER BY updated_at, id
          LIMIT $2`,
        [at, limit],
      );
      return r.rows.map(mapRun);
    },

    async lease(orgId, id, now, until) {
      const at = now.toISOString();
      const r = await executor.execute<Row>(
        `UPDATE kitchen_runs SET lease_until = $1
          WHERE org_id = $2 AND id = $3 AND (lease_until IS NULL OR lease_until <= $4) RETURNING id`,
        [until.toISOString(), orgId, id, at],
      );
      return r.rows.length > 0;
    },

    async finish(orgId, id, changes, now) {
      const sets: string[] = ["lease_until = NULL", "updated_at = $1"];
      const params: unknown[] = [now.toISOString()];
      for (const [key, column] of Object.entries(CHANGE_COLUMNS) as Array<[keyof RunChanges, string]>) {
        if (!(key in changes)) continue;
        const value = changes[key];
        params.push(typeof value === "boolean" ? (value ? 1 : 0) : value);
        sets.push(`${column} = $${params.length}`);
      }
      params.push(orgId, id);
      await executor.execute(
        `UPDATE kitchen_runs SET ${sets.join(", ")} WHERE org_id = $${params.length - 1} AND id = $${params.length}`,
        params,
      );
    },

    async startSending(orgId, id, now) {
      const at = now.toISOString();
      const r = await executor.execute<Row>(
        `UPDATE kitchen_runs SET state = 'sending', closes_at = NULL, updated_at = $1
          WHERE org_id = $2 AND id = $3 AND state = 'pending' AND closes_at <= $1 RETURNING id`,
        [at, orgId, id],
      );
      return r.rows.length > 0;
    },

    async idle(cutoff, since, limit) {
      const at = cutoff.toISOString();
      const r = await executor.execute<Row>(
        `SELECT d.org_id AS org_id, 'dish' AS kind, d.id AS source_id, d.cook AS started_by
           FROM kitchen_dishes d
           LEFT JOIN kitchen_runs r ON r.kind = 'dish' AND r.source_id = d.id AND r.org_id = d.org_id
          WHERE d.org_id IS NOT NULL AND d.state IN ('draft', 'open') AND d.updated_at <= $1
            AND (r.id IS NULL OR (r.state = 'open' AND (r.reopened_at IS NULL OR r.reopened_at <= $1)))
         UNION ALL
         SELECT i.org_id AS org_id, 'purchase' AS kind, i.purchase_id AS source_id, MIN(i.created_by) AS started_by
           FROM kitchen_items i
           LEFT JOIN kitchen_runs r ON r.kind = 'purchase' AND r.source_id = i.purchase_id AND r.org_id = i.org_id
          WHERE i.purchase_id IS NOT NULL AND i.org_id IS NOT NULL AND i.created_at >= $2
            AND (r.id IS NULL OR (r.state = 'open' AND (r.reopened_at IS NULL OR r.reopened_at <= $1)))
          GROUP BY i.org_id, i.purchase_id
         HAVING MAX(i.created_at) <= $1 AND SUM(CASE WHEN i.state <> 'removed' THEN 1 ELSE 0 END) > 0
         LIMIT $3`,
        [at, since.toISOString(), limit],
      );
      return r.rows.map((row) => ({
        orgId: String(row.org_id),
        kind: row.kind as KitchenRunKind,
        sourceId: String(row.source_id),
        startedBy: String(row.started_by),
      }));
    },
  };
}
