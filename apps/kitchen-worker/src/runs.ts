// Finalized bills go to SplitEco (cookpool-on-spliteco SX-6, design §5).
//
// A run is a dish and its claims, or a grocery run's items in one kitchen.
// While it is open nothing reaches SplitEco (design §3). Then:
//
//   close     its starter (POST …/kitchen/runs/{run}/close), or the sweep once
//             nothing changed for RUN_IDLE_HOURS: a kitchen_runs row in
//             `pending`, closing RUN_UNDO_MINUTES later; `about_to_finalize`
//             goes to everyone in it.
//   undo      anyone in the kitchen who can claim, inside the window: back to open.
//   post      the per-minute sweep, once the window is over: a dish is
//             finalized (as its cook), then ONE finalized itemized expense is
//             POSTed to the kitchen's SplitEco group as the starter, with
//             sourceRef = the run id and Idempotency-Key `{run}:v1`. Before
//             posting, Cookpool's own expenses in the group are listed: one
//             already carrying this sourceRef (an earlier attempt whose answer
//             was lost) is adopted, never posted twice. `sent_to_spliteco`
//             follows. SplitEco unreachable: attempts and a backoff
//             (1, 2, 4 … 60 minutes); the run reads "Waiting to send".
//   edit      a Cookpool edit (a dish corrected, a grocery item changed or
//             undone) bumps the run's version; the sweep GETs the expense
//             and, when its updatedAt/updatedBy are still Cookpool's last
//             write, PATCHes it (`{run}:v{version}`) — or DELETEs it when
//             nothing is left. Changed or deleted in SplitEco: the run is
//             `changed` and Cookpool never writes to it again.
//
// What an expense holds (design §5, and the owner's call that the kitchen's
// pantry is bought together):
//   - a grocery run: its items in the kitchen's pantry at Cookpool's prices,
//     paid by whoever paid for each, shared equally by the kitchen's members
//     (largest remainder, in roster order);
//   - a dish: what the cook brought — ingredients from their own pantry or
//     bought for the dish, and the extras — at Cookpool's prices, paid by the
//     cook, shared by the claims exactly as the dish splits (`splitDish`: fixed
//     amounts off the top, portions by largest remainder, unclaimed portions
//     the cook's). Ingredients taken from a kitchen's pantry were paid for
//     when that pantry's groceries were sent, so they are named in the notes
//     and not charged again.
// Each person's share is itemized over the lines by the lines' costs
// (largest remainder), so their items add up to their share exactly.

import {
  KITCHEN_ERROR_REASONS,
  RUN_IDLE_HOURS,
  RUN_UNDO_MINUTES,
  type KitchenRun,
  type KitchenRunResponse,
  type KitchenRunStatus,
} from "@saas/contracts/kitchen";
import { createTimings } from "@saas/contracts/timing";
import { createSqlExecutor } from "@saas/db/d1";
import type { Uuid } from "@saas/db/ids";
import {
  createKitchenRepository,
  createKitchenRunsRepository,
  type KitchenDishRecord,
  type KitchenRepository,
  type KitchenRunKind,
  type KitchenRunRecord,
  type KitchenRunsRepository,
  type RunChanges,
  type RunPurchaseLine,
  type RunUse,
} from "@saas/db/kitchen";
import { formatQuantity, type Dimension } from "@saas/kitchen-engine/units";
import { splitByWeights } from "@saas/kitchen-engine/money";
import { groupAllows, requireGroupAction } from "./authz.js";
import type { OrgContext, RequestContext } from "./context.js";
import type { Env } from "./env.js";
import { finalize } from "./handlers/dish-split.js";
import { conflict, forbidden, notFound, successResponse, unavailable } from "./http.js";
import { createPeople } from "./identity-client.js";
import { generateRequestId, parsePublicId, toPublicId } from "./ids.js";
import { createKitchenDirectory, type KitchenDirectory } from "./kitchen-groups.js";
import { notifyRunFinalizing } from "./live.js";
import { isoDay } from "./pantry.js";
import { inSplitOrder, splitDish } from "./split.js";
import { type Spliteco, type SplitecoError, type SplitecoExpense, type SplitecoExpenseBody } from "./spliteco-client.js";
import { splitecoGroupUrl } from "./spliteco-links.js";

export const RUN_IDLE_MS = RUN_IDLE_HOURS * 60 * 60 * 1000;
export const RUN_UNDO_MS = RUN_UNDO_MINUTES * 60 * 1000;
/** How long one sweep holds a run. */
export const RUN_LEASE_MS = 2 * 60 * 1000;
/** The most runs one sweep closes, and works on. */
export const RUN_SWEEP_MAX = 50;
/** Grocery runs older than this are never closed by the sweep (they predate SX-6, or were forgotten). */
export const RUN_PURCHASE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/** Minutes until the next attempt after `attempts` failures: 1, 2, 4 … at most 60. */
export function backoffMinutes(attempts: number): number {
  return Math.min(60, 2 ** Math.max(0, attempts - 1));
}

// ── Run ids ───────────────────────────────────────────────

export function runIdOf(kind: KitchenRunKind, sourceId: string): string {
  return toPublicId(kind === "dish" ? "dsh" : kind === "use" ? "txn" : "pur", sourceId);
}

/**
 * `dsh_…` or `pur_…` → what it is; null for anything else. A use's run
 * (`txn_…`, KS-4) has no routes: it is undone by reversing its transaction.
 */
export function parseRunId(id: string): { kind: KitchenRunKind; sourceId: Uuid } | null {
  const dish = parsePublicId("dsh", id);
  if (dish) return { kind: "dish", sourceId: dish };
  const purchase = parsePublicId("pur", id);
  return purchase ? { kind: "purchase", sourceId: purchase } : null;
}

// ── The expense ───────────────────────────────────────────

export interface RunLine {
  label: string;
  costMinor: number;
}

/**
 * Each person's share spread over the lines by their costs (largest
 * remainder): their items add up to exactly what they owe. People who owe
 * nothing are left out; a line someone owes nothing of is not in their list.
 */
export function itemize(
  lines: readonly RunLine[],
  owed: ReadonlyArray<{ subjectId: string; owedMinor: number }>,
): Array<{ subjectId: string; items: Array<{ label: string; amountCents: number }> }> {
  const weights = lines.map((l) => l.costMinor);
  const out: Array<{ subjectId: string; items: Array<{ label: string; amountCents: number }> }> = [];
  for (const o of owed) {
    if (o.owedMinor <= 0) continue;
    const parts = splitByWeights(o.owedMinor, weights);
    out.push({
      subjectId: o.subjectId,
      items: lines.flatMap((l, i) => (parts[i]! > 0 ? [{ label: l.label, amountCents: parts[i]! }] : [])),
    });
  }
  return out;
}

/** What a run sends, in Cookpool's ids; null when it costs nothing. */
export interface RunExpense {
  description: string;
  category: "food" | "groceries";
  currency: string;
  amountMinor: number;
  /** Who paid what (`usr_…`). */
  payers: Array<{ subjectId: string; paidMinor: number }>;
  participants: Array<{ subjectId: string; items: Array<{ label: string; amountCents: number }> }>;
  expenseDate: string;
  notes: string | null;
  /** Everyone in it: who hears that it was sent. */
  people: string[];
}

const MAX_LABEL = 100;
const clip = (s: string, n = MAX_LABEL) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A dish's expense: what the cook brought, split by the claims. Throws the engine's error when the shares cannot be split. */
export function dishExpense(dish: KitchenDishRecord): RunExpense | null {
  const own = dish.ingredients.filter((i) => i.orgId === null && i.costMinor > 0);
  const lines: RunLine[] = own.map((i) => ({ label: clip(i.label ? `${i.name} (${i.label})` : i.name), costMinor: i.costMinor }));
  if (dish.extrasMinor > 0) lines.push({ label: "Extras", costMinor: dish.extrasMinor });
  const amountMinor = lines.reduce((sum, l) => sum + l.costMinor, 0);
  if (amountMinor === 0) return null;
  const split = splitDish({ cook: dish.cook, totalMinor: amountMinor, portionsHalf: dish.portionsHalf }, inSplitOrder(dish.cook, dish.shares));
  const fromPantry = dish.ingredients.filter((i) => i.orgId !== null).map((i) => i.name);
  return {
    description: clip(dish.name),
    category: "food",
    currency: dish.currency,
    amountMinor,
    payers: [{ subjectId: dish.cook, paidMinor: amountMinor }],
    participants: itemize(lines, split.amounts),
    expenseDate: isoDay(dish.cookedAt),
    notes: fromPantry.length > 0 ? clip(`From the kitchen's pantry, already in its groceries: ${fromPantry.join(", ")}`, 500) : null,
    people: [...new Set([dish.cook, ...dish.shares.map((s) => s.subjectId)])],
  };
}

/** A grocery run's expense in one kitchen: its items, each paid by its buyer, shared equally by `members`. */
export function purchaseExpense(lines: readonly RunPurchaseLine[], members: readonly string[]): RunExpense | null {
  const kept = lines.filter((l) => l.state !== "removed" && l.priceMinor > 0);
  const amountMinor = kept.reduce((sum, l) => sum + l.priceMinor, 0);
  if (amountMinor === 0 || members.length === 0) return null;
  const paid = new Map<string, number>();
  for (const l of kept) paid.set(l.paidBy, (paid.get(l.paidBy) ?? 0) + l.priceMinor);
  const shares = splitByWeights(amountMinor, members.map(() => 1));
  const runLines = kept.map((l) => ({ label: clip(l.name), costMinor: l.priceMinor }));
  return {
    description: "Groceries",
    category: "groceries",
    currency: kept[0]!.currency,
    amountMinor,
    payers: [...paid].map(([subjectId, paidMinor]) => ({ subjectId, paidMinor })),
    participants: itemize(runLines, members.map((subjectId, i) => ({ subjectId, owedMinor: shares[i]! }))),
    expenseDate: kept[0]!.createdAt.slice(0, 10),
    notes: null,
    people: [...members],
  };
}

/**
 * A use of someone else's item (KS-4, design "Money rules"): `Used 250 ml
 * Milk`, paid by the buyer, owed by whoever had it — the use transaction's
 * splits exactly. Null when it moves no money.
 */
export function useExpense(use: RunUse): RunExpense | null {
  const payers = use.splits.filter((s) => s.paidMinor > 0).map((s) => ({ subjectId: s.subjectId, paidMinor: s.paidMinor }));
  const owed = use.splits.filter((s) => s.owedMinor > 0);
  if (use.reversed || use.totalMinor === 0 || payers.length === 0 || owed.length === 0) return null;
  const label = clip(use.itemName);
  return {
    description: clip(`Used ${formatQuantity(use.qtyMilli, use.dimension as Dimension, use.unit)} ${use.itemName}`),
    category: "groceries",
    currency: use.currency,
    amountMinor: use.totalMinor,
    payers,
    participants: owed.map((s) => ({ subjectId: s.subjectId, items: [{ label, amountCents: s.owedMinor }] })),
    expenseDate: use.occurredAt.slice(0, 10),
    notes: null,
    people: [...new Set(use.splits.map((s) => s.subjectId))],
  };
}

/** The body SplitEco takes, with every Cookpool id as its SplitEco sub; null when someone has none. */
export function expenseBody(
  expense: RunExpense,
  groupId: string,
  runId: string,
  subs: ReadonlyMap<string, string>,
): SplitecoExpenseBody | null {
  const sub = (id: string) => subs.get(id) ?? null;
  const payers = expense.payers.map((p) => ({ userId: sub(p.subjectId), paidCents: p.paidMinor }));
  const participants = expense.participants.map((p) => ({ userId: sub(p.subjectId), items: p.items }));
  if (payers.some((p) => !p.userId) || participants.some((p) => !p.userId)) return null;
  return {
    groupId,
    description: expense.description,
    category: expense.category,
    currency: expense.currency,
    amountCents: expense.amountMinor,
    splitMethod: "itemized",
    payers: payers as Array<{ userId: string; paidCents: number }>,
    participants: participants as Array<{ userId: string; items: Array<{ label: string; amountCents: number }> }>,
    expenseDate: expense.expenseDate,
    notes: expense.notes,
    status: "finalized",
    sourceRef: runId,
  };
}

/**
 * Whether SplitEco's copy carries exactly the money `body` sends: the same
 * amount, the same payers and the same share per person (SX-7). Labels and
 * notes are not compared; a person's edit in SplitEco that changes no money
 * is still told apart by who made it.
 */
export function sameMoney(expense: Pick<SplitecoExpense, "amountCents" | "payers" | "shares">, body: Pick<SplitecoExpenseBody, "amountCents" | "payers" | "participants">): boolean {
  if (expense.amountCents !== body.amountCents) return false;
  const tally = (rows: Array<[string, number]>) => {
    const m = new Map<string, number>();
    for (const [id, cents] of rows) if (cents !== 0) m.set(id, (m.get(id) ?? 0) + cents);
    return m;
  };
  const same = (a: Map<string, number>, b: Map<string, number>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  return (
    same(tally(expense.payers.map((p) => [p.userId, p.paidCents])), tally(body.payers.map((p) => [p.userId, p.paidCents]))) &&
    same(
      tally(expense.shares.map((p) => [p.userId, p.owedCents])),
      tally(body.participants.map((p) => [p.userId, p.items.reduce((sum, i) => sum + i.amountCents, 0)])),
    )
  );
}

// ── The run as the API shows it ───────────────────────────

export function runStatusOf(run: KitchenRunRecord | null): KitchenRunStatus {
  if (!run) return "open";
  if (run.state === "sending") return run.attempts > 0 ? "waiting" : "pending";
  if (run.state === "sent") return run.attempts > 0 && (run.version > run.syncedVersion || run.deleteWanted) ? "waiting" : "sent";
  return run.state;
}

export function toKitchenRun(
  env: Pick<Env, "SPLITECO_APP_URL">,
  kind: KitchenRunKind,
  sourceId: string,
  startedBy: string,
  run: KitchenRunRecord | null,
  groupId: string | null,
  /** The viewer's SplitEco org slug, for the link (SX-7); null opens their splits. */
  orgSlug: string | null = null,
): KitchenRun {
  const expenseId = run?.splitecoExpenseId ?? null;
  const status = runStatusOf(run);
  return {
    id: runIdOf(kind, sourceId),
    kind,
    status,
    startedBy: run?.startedBy ?? startedBy,
    closesAt: run?.state === "pending" ? run.closesAt : null,
    splitecoExpenseId: expenseId,
    // SplitEco has no link to one expense: the run opens its kitchen's group there.
    splitecoUrl: expenseId && groupId && status !== "deleted" ? splitecoGroupUrl(env, orgSlug, groupId) : null,
    lastError: status === "waiting" ? run?.lastError ?? null : null,
    nextAttemptAt: status === "waiting" ? run?.nextAttemptAt ?? null : null,
  };
}

// ── Database access ───────────────────────────────────────

async function withRuns<T>(
  env: Pick<Env, "PLATFORM_DB">,
  fn: (runs: KitchenRunsRepository, kitchen: KitchenRepository) => Promise<T>,
): Promise<T | null> {
  if (!env.PLATFORM_DB) return null;
  const executor = createSqlExecutor(env.PLATFORM_DB);
  try {
    return await fn(createKitchenRunsRepository(executor), createKitchenRepository(executor));
  } catch {
    return null;
  } finally {
    await executor.dispose();
  }
}

/**
 * A Cookpool write changed a run's contents (a correction, an item edit, an
 * undo): SplitEco catches up on the next sweep — the latest version, or a
 * delete when `deleted`. A canceled dish cancels a run not yet sent.
 * Best-effort; never throws.
 */
export async function touchRun(
  ctx: Pick<RequestContext, "env" | "now">,
  orgId: string,
  kind: KitchenRunKind,
  sourceId: string,
  how: "edited" | "deleted" | "canceled",
): Promise<void> {
  const id = runIdOf(kind, sourceId);
  await withRuns(ctx.env, async (runs) => {
    if (how === "edited") await runs.bump(orgId, id, ctx.now());
    else if (how === "deleted") await runs.wantDeleted(orgId, id, ctx.now());
    else await runs.cancel(orgId, id, ctx.now());
  });
}

/** A kitchen item was edited: the grocery run that bought it catches up. */
export async function touchItemRun(ctx: Pick<RequestContext, "env" | "now">, orgId: string, itemId: string): Promise<void> {
  await withRuns(ctx.env, (runs) => runs.bumpItemPurchase(orgId, itemId, ctx.now()));
}

/** A grocery run was undone in Cookpool: each kitchen's run catches up — deleted when nothing of it is left there. */
export async function touchPurchaseRuns(ctx: Pick<RequestContext, "env" | "now">, purchaseId: string): Promise<void> {
  await withRuns(ctx.env, async (runs) => {
    for (const run of await runs.bySource("purchase", purchaseId)) {
      const lines = await runs.purchaseLines(run.orgId, purchaseId);
      const left = lines.some((l) => l.state !== "removed");
      if (left) await runs.bump(run.orgId, run.id, ctx.now());
      else if (run.state === "open" || run.state === "pending") await runs.cancel(run.orgId, run.id, ctx.now());
      else await runs.wantDeleted(run.orgId, run.id, ctx.now());
    }
  });
}

/**
 * A use of someone else's item was logged (KS-4): its run closes at once,
 * and posts when the undo window is over. The end of the window; null
 * without a database. A replayed use finds the run already closed and
 * answers its window. Best-effort; never throws.
 */
export async function closeUseRun(
  ctx: Pick<RequestContext, "env" | "now">,
  orgId: string,
  txnId: string,
  actor: string,
): Promise<string | null> {
  const now = ctx.now();
  const id = runIdOf("use", txnId);
  return withRuns(ctx.env, async (runs) => {
    await runs.close({ orgId, id, kind: "use", sourceId: txnId, startedBy: actor, closedBy: actor, closesAt: new Date(now.getTime() + RUN_UNDO_MS), now });
    return (await runs.get(orgId, id))?.closesAt ?? null;
  });
}

/**
 * A use's transaction was reversed (KS-4): inside the window its run is
 * canceled and nothing is sent; once sent, its expense is deleted on the
 * next sweep. Best-effort; never throws.
 */
export async function undoUseRun(ctx: Pick<RequestContext, "env" | "now">, orgId: string, txnId: string): Promise<void> {
  const id = runIdOf("use", txnId);
  await withRuns(ctx.env, async (runs) => {
    if (!(await runs.cancel(orgId, id, ctx.now()))) await runs.wantDeleted(orgId, id, ctx.now());
  });
}

/** An old-style Finalize (no undo window): the run posts on the next sweep. */
export async function closeFinalizedDish(ctx: RequestContext, dish: KitchenDishRecord): Promise<void> {
  if (!dish.orgId || dish.state !== "finalized") return;
  const now = ctx.now();
  await withRuns(ctx.env, (runs) =>
    runs.close({
      orgId: dish.orgId!,
      id: runIdOf("dish", dish.id),
      kind: "dish",
      sourceId: dish.id,
      startedBy: dish.cook,
      closedBy: ctx.actor.subjectId,
      closesAt: now,
      now,
    }),
  );
}

// ── The routes ────────────────────────────────────────────

interface RunSubject {
  kind: KitchenRunKind;
  sourceId: Uuid;
  startedBy: string;
  /** A dish: still draft or open (closable). A grocery run: some item not undone. */
  closable: boolean;
  /** Who hears about_to_finalize. */
  people: string[];
  name: string;
  path: string;
}

/** What `{run}` names in this kitchen; null when nothing (404). */
async function subjectOf(ctx: OrgContext, kitchen: KitchenRepository, runs: KitchenRunsRepository, param: string): Promise<RunSubject | null | "unavailable"> {
  const parsed = parseRunId(param);
  if (!parsed) return null;
  if (parsed.kind === "dish") {
    const found = await kitchen.getDish(parsed.sourceId, { cook: null, orgIds: [ctx.orgId] });
    if (!found.ok) return found.error.kind === "not_found" ? null : "unavailable";
    const dish = found.value;
    if (dish.orgId !== ctx.orgId) return null;
    return {
      kind: "dish",
      sourceId: parsed.sourceId,
      startedBy: dish.cook,
      closable: dish.state === "draft" || dish.state === "open",
      people: [...new Set([dish.cook, ...dish.shares.map((s) => s.subjectId)])],
      name: dish.name,
      path: `/dishes/${toPublicId("dsh", dish.id)}`,
    };
  }
  const lines = await runs.purchaseLines(ctx.orgId, parsed.sourceId);
  if (lines.length === 0) return null;
  const roster = await ctx.roster.members(ctx.orgId);
  return {
    kind: "purchase",
    sourceId: parsed.sourceId,
    startedBy: lines[0]!.createdBy,
    closable: lines.some((l) => l.state !== "removed"),
    people: roster.ok ? roster.members.map((m) => m.subjectId) : [],
    name: "Groceries",
    path: "/home",
  };
}

async function runAnswer(ctx: OrgContext, subject: RunSubject, run: KitchenRunRecord | null): Promise<Response> {
  const link = await ctx.directory.kitchen(ctx.orgId);
  // The viewer's SplitEco org, for the link: read only once there is an expense to open.
  let orgSlug: string | null = null;
  if (run?.splitecoExpenseId && link) {
    const home = await ctx.directory.spliteco.as(ctx.actor.subjectId).home();
    orgSlug = home.ok ? home.value.slug : null;
  }
  return successResponse<KitchenRunResponse>(
    { run: toKitchenRun(ctx.env, subject.kind, subject.sourceId, subject.startedBy, run, link?.splitecoGroupId ?? null, orgSlug) },
    ctx.requestId,
  );
}

type Handler = (ctx: OrgContext, subject: RunSubject, runs: KitchenRunsRepository) => Promise<Response>;

async function withSubject(ctx: OrgContext, param: string, handle: Handler): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.dish.claim");
  if (denied) return denied;
  const answer = await withRuns(ctx.env, async (runs, kitchen) => {
    const subject = await subjectOf(ctx, kitchen, runs, param);
    if (subject === "unavailable") return unavailable(ctx.requestId);
    if (!subject) return notFound(ctx.requestId);
    return handle(ctx, subject, runs);
  });
  return answer ?? unavailable(ctx.requestId);
}

/** GET …/kitchen/runs/{run} */
export function handleGetRun(ctx: OrgContext, _request: Request, params: readonly string[]): Promise<Response> {
  return withSubject(ctx, params[0]!, async (ctx, subject, runs) =>
    runAnswer(ctx, subject, await runs.get(ctx.orgId, runIdOf(subject.kind, subject.sourceId))),
  );
}

/** POST …/kitchen/runs/{run}/close — its starter (or an admin for a dish): the undo window opens. */
export function handleCloseRun(ctx: OrgContext, _request: Request, params: readonly string[]): Promise<Response> {
  return withSubject(ctx, params[0]!, async (ctx, subject, runs) => {
    const id = runIdOf(subject.kind, subject.sourceId);
    const me = ctx.actor.subjectId;
    if (me !== subject.startedBy && !(subject.kind === "dish" && (await groupAllows(ctx, "kitchen.dish.finalize_any")))) {
      return forbidden(ctx.requestId, "Only whoever started it can close it", KITCHEN_ERROR_REASONS.NOT_CREATOR);
    }
    const existing = await runs.get(ctx.orgId, id);
    if (existing?.state === "pending") return runAnswer(ctx, subject, existing);
    if (!subject.closable || (existing && existing.state !== "open")) {
      return conflict(ctx.requestId, "This is not open any more", KITCHEN_ERROR_REASONS.RUN_NOT_OPEN, { status: runStatusOf(existing) });
    }
    const now = ctx.now();
    const closed = await runs.close({
      orgId: ctx.orgId,
      id,
      kind: subject.kind,
      sourceId: subject.sourceId,
      startedBy: subject.startedBy,
      closedBy: me,
      closesAt: new Date(now.getTime() + RUN_UNDO_MS),
      now,
    });
    const run = await runs.get(ctx.orgId, id);
    if (!closed) {
      return run?.state === "pending"
        ? runAnswer(ctx, subject, run)
        : conflict(ctx.requestId, "This is not open any more", KITCHEN_ERROR_REASONS.RUN_NOT_OPEN, { status: runStatusOf(run) });
    }
    await ctx.defer(() =>
      notifyRunFinalizing(ctx, "about_to_finalize", { orgId: ctx.orgId, runId: id, name: subject.name, people: subject.people, path: subject.path }, RUN_UNDO_MINUTES),
    );
    return runAnswer(ctx, subject, run);
  });
}

/** POST …/kitchen/runs/{run}/undo — anyone in the kitchen, inside the window: open again. */
export function handleUndoRun(ctx: OrgContext, _request: Request, params: readonly string[]): Promise<Response> {
  return withSubject(ctx, params[0]!, async (ctx, subject, runs) => {
    const id = runIdOf(subject.kind, subject.sourceId);
    const undone = await runs.undo(ctx.orgId, id, ctx.now());
    const run = await runs.get(ctx.orgId, id);
    if (!undone && run?.state !== "open") {
      return conflict(ctx.requestId, "It is too late to undo this", KITCHEN_ERROR_REASONS.UNDO_TOO_LATE, { status: runStatusOf(run) });
    }
    return runAnswer(ctx, subject, run);
  });
}

// ── The sweep ─────────────────────────────────────────────

export interface RunSweepOutcome {
  /** Runs the sweep closed (12 hours idle). */
  closed: number;
  /** Expenses posted, updated, deleted. */
  posted: number;
  updated: number;
  deleted: number;
  /** Runs found changed in SplitEco. */
  changed: number;
  /** Attempts that failed and will be retried. */
  waiting: number;
}

export function runSweepLine(o: RunSweepOutcome): string {
  return `[scheduled] runs: closed=${o.closed} posted=${o.posted} updated=${o.updated} deleted=${o.deleted} changed=${o.changed} waiting=${o.waiting}`;
}

export interface RunSweepOptions {
  now?: () => Date;
  /** Test seam: SplitEco as the sweep sees it. */
  spliteco?: Spliteco;
}

function sweepContext(env: Env, clock: () => Date, directory: KitchenDirectory, requestId: string, actor: string): RequestContext {
  return {
    env,
    requestId,
    actor: { subjectType: actor === "kitchen-worker" ? "system" : "user", subjectId: actor },
    timings: createTimings(),
    now: clock,
    directory,
    roster: directory.roster,
    groups: directory.groups,
    people: createPeople(env.IDENTITY_WORKER, requestId),
    defer: async (work) => {
      try {
        await work();
      } catch {
        // Best-effort.
      }
    },
  };
}

/** Close idle runs, then post, update and delete what is due. Null without a database. */
export async function runRunSweep(env: Env, options: RunSweepOptions = {}): Promise<RunSweepOutcome | null> {
  if (!env.PLATFORM_DB) return null;
  const clock = options.now ?? (() => new Date());
  const requestId = generateRequestId();
  const directory = createKitchenDirectory(env, requestId, { as: null, ...(options.spliteco ? { spliteco: options.spliteco } : {}) });
  const outcome: RunSweepOutcome = { closed: 0, posted: 0, updated: 0, deleted: 0, changed: 0, waiting: 0 };
  const executor = createSqlExecutor(env.PLATFORM_DB);
  try {
    const runs = createKitchenRunsRepository(executor);
    const kitchen = createKitchenRepository(executor);
    const now = clock();

    // 1. Idle 12 hours: closed by the sweep, the window opens.
    const idle = await runs.idle(new Date(now.getTime() - RUN_IDLE_MS), new Date(now.getTime() - RUN_PURCHASE_LOOKBACK_MS), RUN_SWEEP_MAX);
    for (const r of idle) {
      const id = runIdOf(r.kind, r.sourceId);
      const closed = await runs.close({ ...r, id, closedBy: "kitchen-worker", closesAt: new Date(now.getTime() + RUN_UNDO_MS), now });
      if (!closed) continue;
      outcome.closed += 1;
      const ctx = sweepContext(env, clock, directory, requestId, "kitchen-worker");
      const notice = await noticeOf(ctx, kitchen, runs, r.orgId, r.kind, r.sourceId);
      if (notice) await notifyRunFinalizing(ctx, "about_to_finalize", { orgId: r.orgId, runId: id, ...notice }, RUN_UNDO_MINUTES);
    }

    // 2. Due work, one leased run at a time.
    for (const run of await runs.due(now, RUN_SWEEP_MAX)) {
      if (!(await runs.lease(run.orgId, run.id, now, new Date(now.getTime() + RUN_LEASE_MS)))) continue;
      let changes: RunChanges = {};
      try {
        changes = await work(env, clock, directory, requestId, runs, kitchen, run, outcome);
      } catch (err) {
        changes = failed(run, now, err instanceof Error ? err.message : String(err));
        outcome.waiting += 1;
      }
      await runs.finish(run.orgId, run.id, changes, clock());
    }
  } finally {
    await executor.dispose();
  }
  return outcome;
}

/** Who hears about a run, what it is called, where it is. */
async function noticeOf(
  ctx: RequestContext,
  kitchen: KitchenRepository,
  runs: KitchenRunsRepository,
  orgId: string,
  kind: KitchenRunKind,
  sourceId: string,
): Promise<{ name: string; people: string[]; path: string } | null> {
  if (kind === "dish") {
    const found = await kitchen.getDish(sourceId as Uuid, { cook: null, orgIds: [orgId as Uuid] });
    if (!found.ok) return null;
    const dish = found.value;
    return { name: dish.name, people: [...new Set([dish.cook, ...dish.shares.map((s) => s.subjectId)])], path: `/dishes/${toPublicId("dsh", dish.id)}` };
  }
  void runs;
  const roster = await ctx.roster.members(orgId as Uuid);
  return { name: "Groceries", people: roster.ok ? roster.members.map((m) => m.subjectId) : [], path: "/home" };
}

function failed(run: KitchenRunRecord, now: Date, message: string): RunChanges {
  const attempts = run.attempts + 1;
  return { attempts, nextAttemptAt: new Date(now.getTime() + backoffMinutes(attempts) * 60_000).toISOString(), lastError: message.slice(0, 300) };
}

const describe = (e: SplitecoError) => `${e.kind}: ${e.message}`;

/** One due run: finalize, post, update or delete. What to write back. */
async function work(
  env: Env,
  clock: () => Date,
  directory: KitchenDirectory,
  requestId: string,
  runs: KitchenRunsRepository,
  kitchen: KitchenRepository,
  run: KitchenRunRecord,
  outcome: RunSweepOutcome,
): Promise<RunChanges> {
  const now = clock();
  const starter = sweepContext(env, clock, directory, requestId, run.startedBy);
  const scope = { cook: null, orgIds: [run.orgId as Uuid] };

  // The window is over: a dish is finalized (as its cook), then it is sent.
  if (run.state === "pending") {
    if (run.kind === "dish") {
      const found = await kitchen.getDish(run.sourceId as Uuid, scope);
      if (!found.ok) return found.error.kind === "not_found" ? { state: "canceled" } : failed(run, now, "The dish could not be read");
      if (found.value.state === "canceled") return { state: "canceled" };
      const done = await finalize(starter, kitchen, found.value, scope, `run_${run.id}`);
      if (done.status !== 200) return failed(run, now, `The dish could not be finalized (${done.status})`);
    }
    if (!(await runs.startSending(run.orgId, run.id, now))) return {};
    run = { ...run, state: "sending" };
  }

  const link = await directory.kitchen(run.orgId);
  if (!link) return failed(run, now, "The kitchen has no SplitEco group");
  const spliteco = directory.spliteco.as(run.startedBy);

  // What Cookpool's copy says now.
  async function build(): Promise<{ ok: true; body: SplitecoExpenseBody | null; people: string[] } | { ok: false; message: string }> {
    let expense: RunExpense | null;
    if (run.kind === "dish") {
      const found = await kitchen.getDish(run.sourceId as Uuid, scope);
      if (!found.ok) return { ok: false, message: "The dish could not be read" };
      try {
        expense = dishExpense(found.value);
      } catch (err) {
        return { ok: false, message: `The dish's shares do not add up: ${err instanceof Error ? err.message : String(err)}` };
      }
    } else if (run.kind === "use") {
      const use = await runs.useOf(run.orgId, run.sourceId);
      expense = use ? useExpense(use) : null;
    } else {
      const lines = await runs.purchaseLines(run.orgId, run.sourceId);
      const roster = await directory.roster.members(run.orgId as Uuid);
      if (!roster.ok) return { ok: false, message: "The kitchen's members could not be read" };
      expense = purchaseExpense(lines, roster.members.map((m) => m.subjectId));
    }
    if (!expense) return { ok: true, body: null, people: [] };
    const ids = [...new Set([...expense.payers.map((p) => p.subjectId), ...expense.participants.map((p) => p.subjectId)])];
    const subs = await directory.subsOf(ids);
    if (!subs) return { ok: false, message: "SplitEco ids could not be read" };
    const body = expenseBody(expense, link!.splitecoGroupId, run.id, subs);
    return body ? { ok: true, body, people: expense.people } : { ok: false, message: "Someone in it has no SplitEco account" };
  }

  if (run.state === "sending") {
    // An earlier attempt may have posted it and lost the answer: adopt that one.
    const own = await spliteco.listOwnExpenses(link.splitecoGroupId);
    if (!own.ok) return failed(run, now, describe(own.error));
    const earlier = own.value.find((e) => e.sourceRef === run.id && e.deletedAt === null);
    if (run.deleteWanted) {
      if (earlier) {
        const gone = await spliteco.deleteExpense(earlier.id, `${run.id}:delete`);
        if (!gone.ok && gone.error.kind !== "not_found") return failed(run, now, describe(gone.error));
      }
      outcome.deleted += 1;
      return { state: "deleted", attempts: 0, nextAttemptAt: null, lastError: null };
    }
    if (earlier) {
      // Adopted as Cookpool's last write; the next sweep PATCHes it to the latest.
      return {
        state: "sent",
        splitecoExpenseId: earlier.id,
        splitecoUpdatedAt: earlier.updatedAt,
        splitecoUpdatedBy: earlier.updatedBy,
        syncedVersion: 0,
        attempts: 0,
        nextAttemptAt: null,
        lastError: null,
      };
    }
    const built = await build();
    if (!built.ok) return failed(run, now, built.message);
    if (!built.body) return { state: "empty", attempts: 0, nextAttemptAt: null, lastError: null };
    const made = await spliteco.createExpense(built.body, `${run.id}:v1`);
    if (!made.ok) return failed(run, now, describe(made.error));
    outcome.posted += 1;
    const notice = sweepContext(env, clock, directory, requestId, run.closedBy ?? run.startedBy);
    const name = run.kind === "purchase" ? "Groceries" : built.body.description;
    const path = run.kind === "dish" ? `/dishes/${run.id}` : run.kind === "use" ? "/pantry" : "/home";
    await notifyRunFinalizing(notice, "sent_to_spliteco", { orgId: run.orgId, runId: run.id, name, people: built.people, path });
    return {
      state: "sent",
      splitecoExpenseId: made.value.id,
      splitecoUpdatedAt: made.value.updatedAt,
      splitecoUpdatedBy: made.value.updatedBy,
      syncedVersion: run.version,
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    };
  }

  if (run.state === "sent" && run.splitecoExpenseId) {
    // Is SplitEco's copy still Cookpool's last write?
    const current = await spliteco.getExpense(run.splitecoExpenseId);
    if (!current.ok && current.error.kind !== "not_found") return failed(run, now, describe(current.error));
    const theirs =
      !current.ok ||
      current.value.deletedAt !== null ||
      current.value.updatedAt !== run.splitecoUpdatedAt ||
      (current.value.updatedBy ?? null) !== (run.splitecoUpdatedBy ?? null);
    if (theirs && current.ok && current.value.deletedAt === null && !run.deleteWanted) {
      // Cookpool's own PATCH may have landed with its answer lost (SX-7): the
      // starter's sub wrote it and its money is what Cookpool sends now. Then
      // it is Cookpool's write, not a person's edit: adopt it.
      const subs = await directory.subsOf([run.startedBy]);
      const sub = subs?.get(run.startedBy) ?? null;
      if (sub !== null && current.value.updatedBy === sub) {
        const built = await build();
        if (built.ok && built.body && sameMoney(current.value, built.body)) {
          return {
            splitecoUpdatedAt: current.value.updatedAt,
            splitecoUpdatedBy: current.value.updatedBy,
            syncedVersion: run.version,
            attempts: 0,
            nextAttemptAt: null,
            lastError: null,
          };
        }
      }
    }
    if (theirs) {
      // A delete Cookpool wanted anyway is done, whoever did it.
      if (run.deleteWanted && (!current.ok || current.value.deletedAt !== null)) {
        outcome.deleted += 1;
        return { state: "deleted", attempts: 0, nextAttemptAt: null, lastError: null };
      }
      outcome.changed += 1;
      return { state: "changed", attempts: 0, nextAttemptAt: null, lastError: null };
    }
    const built = run.deleteWanted ? ({ ok: true, body: null, people: [] } as const) : await build();
    if (!built.ok) return failed(run, now, built.message);
    if (!built.body) {
      const gone = await spliteco.deleteExpense(run.splitecoExpenseId, `${run.id}:delete`);
      if (!gone.ok && gone.error.kind !== "not_found") return failed(run, now, describe(gone.error));
      outcome.deleted += 1;
      return { state: "deleted", syncedVersion: run.version, attempts: 0, nextAttemptAt: null, lastError: null };
    }
    const patch: Omit<SplitecoExpenseBody, "groupId" | "status"> = {
      description: built.body.description,
      category: built.body.category,
      currency: built.body.currency,
      amountCents: built.body.amountCents,
      splitMethod: built.body.splitMethod,
      payers: built.body.payers,
      participants: built.body.participants,
      expenseDate: built.body.expenseDate,
      notes: built.body.notes,
      sourceRef: built.body.sourceRef,
    };
    const updated = await spliteco.updateExpense(run.splitecoExpenseId, patch, `${run.id}:v${run.version}`);
    if (!updated.ok) return failed(run, now, describe(updated.error));
    outcome.updated += 1;
    return {
      splitecoUpdatedAt: updated.value.updatedAt,
      splitecoUpdatedBy: updated.value.updatedBy,
      syncedVersion: run.version,
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    };
  }
  return {};
}
