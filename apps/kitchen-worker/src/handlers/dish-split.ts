import { KITCHEN_ERROR_REASONS, LEFTOVERS_CATEGORY } from "@saas/contracts/kitchen";
import { asUuid, type Uuid } from "@saas/db/ids";
import type {
  CorrectDishInput,
  DishLeftoverChange,
  FinalizeDishInput,
  KitchenDishError,
  KitchenDishRecord,
  KitchenDishScope,
  KitchenRepository,
  KitchenSplit,
  NewKitchenItem,
  NewKitchenTxn,
} from "@saas/db/kitchen";
import { reverseSplits } from "@saas/kitchen-engine/ledger";
import { formatMinor } from "@saas/kitchen-engine/money";
import { groupAllows, requireGroupAction, requireOrgAction } from "../authz.js";
import type { OrgContext, RequestContext } from "../context.js";
import { withKitchenRepo } from "../db.js";
import { dishAudits, dishErrorResponse } from "../dishes.js";
import { emailPortionSet } from "../emails.js";
import { conflict, forbidden, notFound, readJsonObject, unavailable, unprocessable, validationError } from "../http.js";
import { requestIdempotencyKey } from "../idempotency.js";
import { parsePublicId, toPublicId } from "../ids.js";
import { isoDay } from "../pantry.js";
import { notInGroup } from "../roster-client.js";
import {
  HALF_PORTION_MILLI,
  LEFTOVERS_UNIT,
  inSplitOrder,
  leftoversName,
  newShares,
  parseShares,
  parseModeSplit,
  sharesForMode,
  type ParsedModeSplit,
  portionsHalfOf,
  sharesMisfit,
  splitDish,
  splitErrorResponse,
  type DishSplit,
  type ParsedShare,
} from "../split.js";
import { Fields, subjectId as subjectIdOf, text } from "../validate.js";
import { dishResponse, myGroups, readable } from "./dishes.js";
import { closeFinalizedDish, touchRun } from "../runs.js";

// Splitting a dish shared with a group (CP-16), /v1/organizations/{org}/kitchen/dishes/{dsh}/…
//
//   PUT  …/claims/me   kitchen.dish.claim (members — not viewers): claim half portions of an open dish
//   PUT  …/claims/{subjectId}  the same grant (SM-6): set any member's half portions of an open dish
//   PUT  …/shares      its cook, or kitchen.dish.finalize_any: replace every share of a draft or open dish
//   POST …/finalize    its cook, or kitchen.dish.finalize_any: the dish transaction, leftovers, finalized
//   POST …/correct     its cook, or kitchen.dish.finalize_any: reversal + a new dish transaction
//
// and POST /v1/kitchen/me/dishes/{dsh}/finalize — its cook, for a dish just
// for them (nothing to split: it is only marked finalized) or one shared
// with a group (the same write as the group's route).
//
// A dish not shared with the path's group is the opaque 404, as is a role
// without the route's grant (a viewer); a member who is not the cook gets 403
// `not_creator`. Every write is ONE batch, guarded by the dish's state and,
// for finalize and correct, by the version the split was planned from: a
// claim landing in between fails the batch, and the write is planned once
// more from a fresh read (409 `stale` on a second loss). Finalize and correct
// are idempotent: a finalized dish answers as it is, and a retried correction
// finds the transaction it posted. Every share written records its caller as
// `set_by` (SM-6).

/** The dishes shared with the request's group. */
function inGroup(ctx: OrgContext): KitchenDishScope {
  return { cook: null, orgIds: [ctx.orgId] };
}

/** The dish as the path names it, shared with the path's group; or the response to send instead. */
async function groupDish(
  ctx: OrgContext,
  repo: KitchenRepository,
  dishId: Uuid,
): Promise<{ ok: true; dish: KitchenDishRecord } | { ok: false; response: Response }> {
  const found = await ctx.timings.measure("db", () => repo.getDish(dishId, inGroup(ctx)));
  if (found.ok) return { ok: true, dish: found.value };
  return { ok: false, response: found.error.kind === "not_found" ? notFound(ctx.requestId) : unavailable(ctx.requestId) };
}

/** Its cook, or an owner or admin (`kitchen.dish.finalize_any`); null when allowed. */
async function cookOrAdmin(ctx: OrgContext, dish: KitchenDishRecord, doing: string): Promise<Response | null> {
  if (dish.cook === ctx.actor.subjectId || (await groupAllows(ctx, "kitchen.dish.finalize_any"))) return null;
  return forbidden(ctx.requestId, `Only whoever cooked a dish, or an owner or admin, can ${doing} it`, KITCHEN_ERROR_REASONS.NOT_CREATOR);
}

/** Everyone a set of shares names must be in the group; null when they are. */
async function eatersInGroup(ctx: OrgContext, shares: readonly ParsedShare[]): Promise<Response | null> {
  if (shares.length === 0) return null;
  const roster = await ctx.timings.measure("roster", () => ctx.roster.members(ctx.orgId));
  if (!roster.ok) return unavailable(ctx.requestId);
  const outsiders = notInGroup(roster.members, shares.map((s) => s.subjectId));
  if (outsiders.length === 0) return null;
  return unprocessable(ctx.requestId, "Everyone who had some must be in the group", KITCHEN_ERROR_REASONS.NOT_IN_GROUP, {
    subjectIds: outsiders,
  });
}

/** A refused split write. */
function refused(ctx: RequestContext, error: KitchenDishError, doing: string): Response {
  if (error.kind === "stale" || error.kind === "conflict") {
    return conflict(ctx.requestId, "The dish kept changing while this was written; read it again and retry", KITCHEN_ERROR_REASONS.STALE);
  }
  if (error.kind === "invalid") return splitErrorResponse(ctx.requestId, new Error(error.reason));
  return dishErrorResponse(ctx.requestId, error, doing);
}

/** The shares as a body sends them: listed, or a split mode resolved once the dish's total is read (KS-7). */
type SharesSent = { kind: "shares"; shares: ParsedShare[] } | { kind: "mode"; split: ParsedModeSplit };

/** The shares body of `…/shares` and `…/correct` (`shares`, or `{ mode, members }`), and the correction's note. */
function parseSharesBody(body: Record<string, unknown>, withNote: boolean): { ok: true; sent: SharesSent; note: string | null } | { ok: false; fields: Fields } {
  const fields = new Fields();
  let sent: SharesSent | undefined;
  if (body.mode !== undefined && body.mode !== null) {
    const split = parseModeSplit(fields, body);
    if (split) sent = { kind: "mode", split };
  } else {
    const shares = parseShares(fields, body.shares);
    if (shares) sent = { kind: "shares", shares };
  }
  const note = withNote ? text(fields, "note", body.note, 500, true) : null;
  if (!fields.ok || sent === undefined || note === undefined) return { ok: false, fields };
  return { ok: true, sent, note };
}

/** The shares to write for `dish`: as listed, or its total split by the mode (422 when Exact or % do not add up). */
function resolveShares(ctx: RequestContext, dish: KitchenDishRecord, sent: SharesSent): ParsedShare[] | Response {
  if (sent.kind === "shares") return sent.shares;
  const shares = sharesForMode(dish.totalMinor, sent.split);
  return typeof shares === "string" ? validationError(ctx.requestId, { members: [shares] }) : shares;
}

// ── Claims, and anyone's portion (SM-6) ────────────────────

/** PUT …/claims/me — the caller's own half portions. */
export async function handleClaimDish(ctx: OrgContext, request: Request, params: readonly string[]): Promise<Response> {
  return setPortion(ctx, request, params[0]!, "me");
}

/** PUT …/claims/{subjectId} — anyone's half portions (SM-6); `me` is the caller, as above. */
export async function handleSetPortion(ctx: OrgContext, request: Request, params: readonly string[]): Promise<Response> {
  return setPortion(ctx, request, params[0]!, params[1]!);
}

/** A path segment as sent, percent-decoded; as is when it does not decode. */
function pathSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Set `subjectParam`'s half portions of an open dish (`me`: the caller's),
 * under the dish's guard: never more than the portions, however many members
 * write at once. Anyone the caller names must be in the group (viewers count:
 * they eat). The share records the caller as who set it; when it is someone
 * else's and they now have some, that person is emailed once the write has
 * committed (once per dish and person, `kitchen.portion_set`).
 */
async function setPortion(ctx: OrgContext, request: Request, dishParam: string, subjectParam: string): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.dish.claim");
  if (denied) return denied;
  const dishId = parsePublicId("dsh", dishParam);
  if (!dishId) return notFound(ctx.requestId);
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const fields = new Fields();
  const named = pathSegment(subjectParam);
  const subjectId = named === "me" ? ctx.actor.subjectId : subjectIdOf(fields, "subjectId", named);
  const portionsHalf = portionsHalfOf(fields, "portionsHalf", body.portionsHalf, 0);
  if (subjectId === undefined || portionsHalf === undefined) return validationError(ctx.requestId, fields.errors);
  const forSomeoneElse = subjectId !== ctx.actor.subjectId;
  const setBy = ctx.actor.subjectId;

  return withKitchenRepo(ctx, async (repo) => {
    const read = await groupDish(ctx, repo, dishId);
    if (!read.ok) return read.response;
    const dish = read.dish;
    // Claims are made on an open dish; an assigned one (a draft) is the cook's to split.
    if (dish.state !== "open") return dishErrorResponse(ctx.requestId, { kind: "dish_not_open", state: dish.state }, "claimed");
    // The caller is in the group (the grant says so); anyone else must be too.
    if (forSomeoneElse) {
      const outsider = await eatersInGroup(ctx, [{ subjectId, portionsHalf, exactMinor: null }]);
      if (outsider) return outsider;
    }

    const result = await ctx.timings.measure("db", () =>
      repo.claimDish({
        dishId,
        subjectId,
        portionsHalf,
        shareId: asUuid(crypto.randomUUID()),
        setBy,
        now: ctx.now(),
      }),
    );
    if (!result.ok) return refused(ctx, result.error, "claimed");
    const set = result.value;
    if (forSomeoneElse && portionsHalf > 0) await ctx.defer(() => emailPortionSet(ctx, set, subjectId));
    return dishResponse(ctx, set);
  });
}

// ── The cook's assignment ──────────────────────────────────

export async function handleSetDishShares(ctx: OrgContext, request: Request, params: readonly string[]): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.dish.finalize");
  if (denied) return denied;
  const dishId = parsePublicId("dsh", params[0]!);
  if (!dishId) return notFound(ctx.requestId);
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const parsed = parseSharesBody(body, false);
  if (!parsed.ok) return validationError(ctx.requestId, parsed.fields.errors);

  return withKitchenRepo(ctx, async (repo) => {
    const read = await groupDish(ctx, repo, dishId);
    if (!read.ok) return read.response;
    const dish = read.dish;
    const notTheirs = await cookOrAdmin(ctx, dish, "split");
    if (notTheirs) return notTheirs;
    if (dish.state !== "draft" && dish.state !== "open") {
      return dishErrorResponse(ctx.requestId, { kind: "dish_not_open", state: dish.state }, "split again (correct it instead)");
    }
    const shares = resolveShares(ctx, dish, parsed.sent);
    if (shares instanceof Response) return shares;
    const outsiders = await eatersInGroup(ctx, shares);
    if (outsiders) return outsiders;
    const misfit = sharesMisfit(ctx.requestId, dish, shares);
    if (misfit) return misfit;

    const result = await ctx.timings.measure("db", () =>
      repo.setDishShares({ dish, shares: newShares(shares), setBy: ctx.actor.subjectId, now: ctx.now() }),
    );
    return result.ok ? dishResponse(ctx, result.value) : refused(ctx, result.error, "split again");
  });
}

// ── Planning finalize and correct ──────────────────────────

/** The longest ledger title a dish transaction gets. */
const MAX_TITLE = 200;

/** The dish's id without its prefix: what its ledger keys are built from. */
function dishHex(dish: KitchenDishRecord): string {
  return toPublicId("dsh", dish.id).slice(4);
}

/** The dish transaction: the cook paid the total, every eater owes their share. None for a dish that cost nothing. */
function dishTxn(
  ctx: RequestContext,
  dish: KitchenDishRecord,
  split: DishSplit,
  idemKey: string,
  now: Date,
): { txn: NewKitchenTxn; splits: KitchenSplit[] } | null {
  if (!dish.orgId || dish.totalMinor === 0) return null;
  const actor = ctx.actor.subjectId;
  return {
    txn: {
      id: asUuid(crypto.randomUUID()),
      orgId: dish.orgId as Uuid,
      kind: "dish",
      title: dish.name.length > MAX_TITLE ? `${dish.name.slice(0, MAX_TITLE - 1)}…` : dish.name,
      totalMinor: dish.totalMinor,
      currency: dish.currency,
      occurredAt: now,
      createdBy: actor,
      sourceKind: "dish",
      sourceId: dish.id,
      idemKey,
      now,
    },
    splits: split.splits.map((s) => ({ subjectId: s.subjectId, paidMinor: s.paidMinor, owedMinor: s.owedMinor })),
  };
}

/** The leftovers: the unclaimed portions, in the cook's own pantry, priced at what they cost the cook. */
function leftoversItem(ctx: RequestContext, dish: KitchenDishRecord, split: DishSplit, idemKey: string, now: Date): NewKitchenItem {
  const actor = ctx.actor.subjectId;
  return {
    id: asUuid(crypto.randomUUID()),
    owner: { kind: "user", subjectId: dish.cook },
    name: leftoversName(dish.name),
    category: LEFTOVERS_CATEGORY,
    dimension: "count",
    displayUnit: LEFTOVERS_UNIT,
    qtyMilli: split.unclaimedHalf * HALF_PORTION_MILLI,
    priceMinor: split.unclaimedMinor,
    currency: dish.currency,
    paidBy: dish.cook,
    boughtOn: isoDay(now),
    expiresOn: null,
    wastePolicy: null,
    createdBy: actor,
    idemKey,
    now,
    sourceDishId: dish.id,
  };
}

/** What the dish's audit events say about its split. */
function splitPayload(dish: KitchenDishRecord, split: DishSplit): Record<string, unknown> {
  return {
    dishId: toPublicId("dsh", dish.id),
    name: dish.name,
    cook: dish.cook,
    totalMinor: dish.totalMinor,
    currency: dish.currency,
    portionsHalf: dish.portionsHalf,
    unclaimedHalf: split.unclaimedHalf,
    amounts: split.amounts.map((a) => ({ subjectId: a.subjectId, owedMinor: a.owedMinor })),
  };
}

function describeSplit(dish: KitchenDishRecord, split: DishSplit): string {
  return split.amounts.map((a) => `${a.subjectId} ${formatMinor(a.owedMinor, dish.currency)}`).join(", ");
}

/**
 * Finalizing a draft or open dish: the dish transaction in its group, the
 * leftovers item when portions went unclaimed, the audit event. A dish for
 * just its cook has nothing to split: it is only marked finalized.
 */
function planFinalize(ctx: RequestContext, dish: KitchenDishRecord, idemKey: string): FinalizeDishInput | Response {
  const now = ctx.now();
  if (!dish.orgId) return { dish, txn: null, leftover: null, now, audits: [] };
  let split: DishSplit;
  try {
    split = splitDish(dish, inSplitOrder(dish.cook, dish.shares));
  } catch (err) {
    return splitErrorResponse(ctx.requestId, err);
  }
  const hex = dishHex(dish);
  // One dish transaction and one leftovers item per finalize: fixed keys, so a race posts neither twice.
  const txn = dishTxn(ctx, dish, split, `dish_${hex}_finalize`, now);
  const leftover = split.unclaimedHalf > 0 ? leftoversItem(ctx, dish, split, `dish_${hex}_leftovers`, now) : null;
  const audits = dishAudits(ctx, {
    type: "kitchen.dish.finalized",
    dishId: dish.id,
    idemKey,
    sharedWith: dish.orgId,
    sourceGroups: [],
    describe: () => ({
      description:
        `Dish ${toPublicId("dsh", dish.id)} "${dish.name}" finalized by ${ctx.actor.subjectId}: ${describeSplit(dish, split)}` +
        (leftover ? `; ${split.unclaimedHalf / 2} portions left over for the cook` : ""),
      payload: {
        ...splitPayload(dish, split),
        txnId: txn ? toPublicId("txn", txn.txn.id) : null,
        leftoverItemId: leftover ? toPublicId("itm", leftover.id) : null,
      },
    }),
  });
  return { dish, txn, leftover, now, audits };
}

/**
 * Correcting a finalized dish with `shares`: the reversal of its dish
 * transaction, a new one, the shares replaced, and its leftovers adjusted —
 * while the cook has not touched them (eaten some, wasted, moved or removed
 * them), which leaves them as they are.
 */
async function planCorrect(
  ctx: RequestContext,
  repo: KitchenRepository,
  dish: KitchenDishRecord,
  input: { shares: readonly ParsedShare[]; note: string | null; idemKey: string },
): Promise<CorrectDishInput | Response> {
  const now = ctx.now();
  const actor = ctx.actor.subjectId;
  const shares = newShares(input.shares);
  let split: DishSplit;
  try {
    split = splitDish(dish, inSplitOrder(dish.cook, shares.map((s, position) => ({ ...s, position }))));
  } catch (err) {
    return splitErrorResponse(ctx.requestId, err);
  }
  const hex = dishHex(dish);
  // Keys from the request's: a retried correction finds the transaction it posted, and writes nothing.
  const key = `dish_${hex}_correct_${input.idemKey}`;

  let reversal: CorrectDishInput["reversal"] = null;
  if (dish.txnId && dish.orgId) {
    const found = await ctx.timings.measure("db", () => repo.getTxn(dish.orgId as Uuid, dish.txnId as Uuid));
    if (!found.ok) return unavailable(ctx.requestId);
    const original = found.value;
    reversal = {
      original,
      id: asUuid(crypto.randomUUID()),
      title: `Reversal: ${original.title}`,
      createdBy: actor,
      note: input.note ?? "The dish was corrected",
      idemKey: `${key}_reversal`,
      splits: reverseSplits(original.splits),
    };
  }
  const txn = dishTxn(ctx, dish, split, key, now);

  let leftover: DishLeftoverChange = { kind: "keep" };
  const wanted = split.unclaimedHalf * HALF_PORTION_MILLI;
  if (dish.leftoverItemId) {
    const found = await ctx.timings.measure("db", () =>
      repo.getItem({ kind: "user", subjectId: dish.cook }, dish.leftoverItemId as Uuid),
    );
    if (!found.ok && found.error.kind !== "not_found") return unavailable(ctx.requestId);
    const item = found.ok ? found.value : null;
    // "Untouched" is what an item edit calls unused: nothing taken, nothing charged.
    if (item && item.state === "active" && item.qtyLeftMilli === item.qtyBoughtMilli && item.costTakenMinor === 0) {
      if (wanted === 0) leftover = { kind: "remove", itemId: item.id, expectedVersion: item.version };
      else if (item.qtyBoughtMilli !== wanted || item.priceMinor !== split.unclaimedMinor) {
        leftover = { kind: "update", itemId: item.id, expectedVersion: item.version, qtyMilli: wanted, priceMinor: split.unclaimedMinor };
      }
    }
  } else if (wanted > 0) {
    leftover = { kind: "create", item: leftoversItem(ctx, dish, split, `dish_${hex}_leftovers_v${dish.version}`, now) };
  }
  const leftoverItemId =
    leftover.kind === "create" ? leftover.item.id : leftover.kind === "remove" ? null : dish.leftoverItemId;

  const audits = dishAudits(ctx, {
    type: "kitchen.dish.corrected",
    dishId: dish.id,
    idemKey: input.idemKey,
    sharedWith: dish.orgId,
    sourceGroups: [],
    describe: () => ({
      description: `Dish ${toPublicId("dsh", dish.id)} "${dish.name}" corrected by ${actor}: ${describeSplit(dish, split)}`,
      payload: {
        ...splitPayload(dish, split),
        reversalId: reversal ? toPublicId("txn", reversal.id) : null,
        reverses: reversal ? toPublicId("txn", reversal.original.id) : null,
        txnId: txn ? toPublicId("txn", txn.txn.id) : null,
        leftoverItemId: leftoverItemId ? toPublicId("itm", leftoverItemId) : null,
        note: input.note,
      },
    }),
  });
  return { dish, reversal, txn, leftover, shares, setBy: actor, now, audits };
}

// ── Finalize ───────────────────────────────────────────────

/**
 * Finalize `dish` (read through `scope`): answered as it is once finalized,
 * refused once canceled, else planned and written — once more from a fresh
 * read if a claim or assignment landed in between.
 */
export async function finalize(
  ctx: RequestContext,
  repo: KitchenRepository,
  first: KitchenDishRecord,
  scope: KitchenDishScope,
  idemKey: string,
): Promise<Response> {
  let dish = first;
  for (let attempt = 0; ; attempt += 1) {
    if (dish.state === "finalized") return dishResponse(ctx, dish);
    if (dish.state === "canceled") return dishErrorResponse(ctx.requestId, { kind: "dish_not_open", state: dish.state }, "finalized");
    const plan = planFinalize(ctx, dish, idemKey);
    if (plan instanceof Response) return plan;
    const result = await ctx.timings.measure("db", () => repo.finalizeDish(plan));
    if (result.ok) {
      // Finalized straight away (no undo window): its run posts on the next sweep (SX-6).
      await closeFinalizedDish(ctx, result.value.dish);
      return dishResponse(ctx, result.value.dish);
    }
    if (result.error.kind !== "stale" || attempt > 0) return refused(ctx, result.error, "finalized");
    const fresh = await ctx.timings.measure("db", () => repo.getDish(dish.id as Uuid, scope));
    if (!fresh.ok) return fresh.error.kind === "not_found" ? notFound(ctx.requestId) : unavailable(ctx.requestId);
    dish = fresh.value;
  }
}

export async function handleFinalizeDish(ctx: OrgContext, request: Request, params: readonly string[]): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.dish.finalize");
  if (denied) return denied;
  const dishId = parsePublicId("dsh", params[0]!);
  if (!dishId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;

  return withKitchenRepo(ctx, async (repo) => {
    const read = await groupDish(ctx, repo, dishId);
    if (!read.ok) return read.response;
    const notTheirs = await cookOrAdmin(ctx, read.dish, "finalize");
    if (notTheirs) return notTheirs;
    return finalize(ctx, repo, read.dish, inGroup(ctx), idem.key);
  });
}

/** POST /v1/kitchen/me/dishes/{dsh}/finalize — the cook's own route, for a dish shared or not. */
export async function handleFinalizeMyDish(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const dishId = parsePublicId("dsh", params[0]!);
  if (!dishId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const groups = await myGroups(ctx);
  if (!groups) return unavailable(ctx.requestId);
  const scope = readable(ctx, groups);

  return withKitchenRepo(ctx, async (repo) => {
    const found = await ctx.timings.measure("db", () => repo.getDish(dishId, scope));
    if (!found.ok) return found.error.kind === "not_found" ? notFound(ctx.requestId) : unavailable(ctx.requestId);
    const dish = found.value;
    if (dish.cook !== ctx.actor.subjectId) {
      return forbidden(ctx.requestId, "Only whoever cooked a dish can finalize it here", KITCHEN_ERROR_REASONS.NOT_CREATOR);
    }
    if (dish.orgId) {
      // Shared with a group: finalizing it there is cooking's own grant.
      const orgId = dish.orgId as Uuid;
      const denied = await ctx.timings.measure("authz", () =>
        requireOrgAction(ctx, orgId, "kitchen.dish.finalize"),
      );
      if (denied) return denied;
    }
    return finalize(ctx, repo, dish, scope, idem.key);
  });
}

// ── Correct ────────────────────────────────────────────────

export async function handleCorrectDish(ctx: OrgContext, request: Request, params: readonly string[]): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.dish.finalize");
  if (denied) return denied;
  const dishId = parsePublicId("dsh", params[0]!);
  if (!dishId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const parsed = parseSharesBody(body, true);
  if (!parsed.ok) return validationError(ctx.requestId, parsed.fields.errors);

  return withKitchenRepo(ctx, async (repo) => {
    const read = await groupDish(ctx, repo, dishId);
    if (!read.ok) return read.response;
    let dish = read.dish;
    const notTheirs = await cookOrAdmin(ctx, dish, "correct");
    if (notTheirs) return notTheirs;
    const shares = resolveShares(ctx, dish, parsed.sent);
    if (shares instanceof Response) return shares;
    const outsiders = await eatersInGroup(ctx, shares);
    if (outsiders) return outsiders;
    const misfit = sharesMisfit(ctx.requestId, dish, shares);
    if (misfit) return misfit;

    for (let attempt = 0; ; attempt += 1) {
      // Until it is finalized, its shares are changed directly (…/shares, …/claims/me).
      if (dish.state !== "finalized") {
        return dishErrorResponse(ctx.requestId, { kind: "dish_not_open", state: dish.state }, "corrected until it is finalized");
      }
      const plan = await planCorrect(ctx, repo, dish, { shares, note: parsed.note, idemKey: idem.key });
      if (plan instanceof Response) return plan;
      const result = await ctx.timings.measure("db", () => repo.correctDish(plan));
      if (result.ok) {
        // Sent already: SplitEco's expense catches up (SX-6).
        await touchRun(ctx, ctx.orgId, "dish", dish.id, "edited");
        return dishResponse(ctx, result.value.dish);
      }
      if (result.error.kind !== "stale" || attempt > 0) return refused(ctx, result.error, "corrected until it is finalized");
      const fresh = await groupDish(ctx, repo, dishId);
      if (!fresh.ok) return fresh.response;
      dish = fresh.dish;
    }
  });
}

// ── Post to the pantry (cookpool-shared-kitchen KS-7) ──────

/**
 * POST /v1/kitchen/me/dishes/{dsh}/post — the cook posts a draft dish shared
 * with a kitchen to its pantry: it opens for claims, so its servings are
 * there for everyone in the kitchen to take (Home's "n of m portions left",
 * the group's Dishes tab), and whatever is unclaimed at finalize becomes the
 * cook's leftovers. Its shares are kept. Posting an open dish again answers
 * it as it is; a dish just for its cook, or one finalized or canceled, is
 * 409 `dish_not_open`.
 */
export async function handlePostMyDish(ctx: RequestContext, _request: Request, params: readonly string[]): Promise<Response> {
  const dishId = parsePublicId("dsh", params[0]!);
  if (!dishId) return notFound(ctx.requestId);
  const groups = await myGroups(ctx);
  if (!groups) return unavailable(ctx.requestId);
  const scope = readable(ctx, groups);

  return withKitchenRepo(ctx, async (repo) => {
    const found = await ctx.timings.measure("db", () => repo.getDish(dishId, scope));
    if (!found.ok) return found.error.kind === "not_found" ? notFound(ctx.requestId) : unavailable(ctx.requestId);
    const dish = found.value;
    if (dish.cook !== ctx.actor.subjectId) {
      return forbidden(ctx.requestId, "Only whoever cooked a dish can post it to the pantry", KITCHEN_ERROR_REASONS.NOT_CREATOR);
    }
    if (dish.state === "open") return dishResponse(ctx, dish);
    if (dish.state !== "draft" || !dish.orgId) {
      return dishErrorResponse(ctx.requestId, { kind: "dish_not_open", state: dish.state }, "posted to the pantry");
    }
    const result = await ctx.timings.measure("db", () => repo.openDish({ dishId: dish.id, now: ctx.now() }));
    return result.ok ? dishResponse(ctx, result.value) : refused(ctx, result.error, "posted to the pantry");
  });
}
