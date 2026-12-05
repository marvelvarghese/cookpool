// Finalized bills go to SplitEco (cookpool-on-spliteco SX-6, design §5).
//
// A run is a dish and its claims, or a grocery run's items in one kitchen.
// Its starter closes it (or it closes itself after RUN_IDLE_HOURS with no
// change); for RUN_UNDO_MINUTES anyone in the kitchen can Undo; then Cookpool
// posts ONE finalized itemized expense to the kitchen's SplitEco group.
//
//   GET  /v1/organizations/{org}/kitchen/runs/{run}        → { run: KitchenRun }
//   POST /v1/organizations/{org}/kitchen/runs/{run}/close  the starter → { run }
//   POST /v1/organizations/{org}/kitchen/runs/{run}/undo   anyone who can claim, inside the window → { run }
//
// `{run}` is the dish's `dsh_…` or the purchase's `pur_…`.

/** Idle this long, a run closes itself. */
export const RUN_IDLE_HOURS = 12;
/** The undo window after a run closes. */
export const RUN_UNDO_MINUTES = 10;

/**
 * What the run screen says:
 * - open: still being cooked or bought; nothing has gone anywhere.
 * - pending: closed; it posts at `closesAt` unless someone undoes it.
 * - waiting: SplitEco could not be reached; Cookpool keeps trying ("Waiting to send").
 * - sent: in SplitEco ("Sent to SplitEco", Open in SplitEco).
 * - changed: someone changed or deleted it in SplitEco; Cookpool no longer writes to it ("Changed in SplitEco").
 * - canceled: the dish was canceled before it was sent.
 * - deleted: undone after it was sent; its expense was deleted.
 * - empty: it cost nothing, so nothing was sent.
 */
export type KitchenRunStatus = "open" | "pending" | "waiting" | "sent" | "changed" | "canceled" | "deleted" | "empty";

export interface KitchenRun {
  /** `dsh_…`, `pur_…` or `txn_…` (a use, KS-4); also the expense's sourceRef in SplitEco. */
  id: string;
  kind: "dish" | "purchase" | "use";
  status: KitchenRunStatus;
  /** Who started it: only they close it. */
  startedBy: string;
  /** Pending: when it posts (ISO-8601). */
  closesAt: string | null;
  /** Sent (or changed there): the SplitEco expense. */
  splitecoExpenseId: string | null;
  /** Open in SplitEco; null when Cookpool has no SplitEco app link. */
  splitecoUrl: string | null;
  /** Waiting: why the last attempt failed, and when the next one is. */
  lastError: string | null;
  nextAttemptAt: string | null;
}

export interface KitchenRunResponse {
  run: KitchenRun;
}
