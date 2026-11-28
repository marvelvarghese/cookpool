import {
  DEFAULT_KITCHEN_CURRENCY,
  KITCHEN_ERROR_REASONS,
  USUALS_DAYS,
  type EditMoveResponse,
  type KitchenUsual,
  type MovesResponse,
  type StockMoveResponse,
  type UsualsResponse,
} from "@saas/contracts/kitchen";
import { asUuid, type Uuid } from "@saas/db/ids";
import type {
  KitchenItemRecord,
  KitchenPantryOwner,
  KitchenRepository,
  KitchenStockMoveVia,
  StockMoved,
  TakeStockInput,
} from "@saas/db/kitchen";
import { costOfUse, formatMinor } from "@saas/kitchen-engine/money";
import { formatQuantity, isUnit } from "@saas/kitchen-engine/units";
import { requireOrgAction } from "../authz.js";
import type { OrgContext, RequestContext } from "../context.js";
import { withKitchenRepo } from "../db.js";
import { canUseIn, type MemberGroup } from "../groups-client.js";
import { notFound, readJsonObject, successResponse, unavailable, unprocessable, validationError } from "../http.js";
import { requestIdempotencyKey } from "../idempotency.js";
import { parseOrgPublicId, parsePublicId, toPublicId } from "../ids.js";
import { idempotencyKeyReused, ledgerAudit } from "../ledger.js";
import { readMeasures, type MeasureBook } from "../measures.js";
import {
  displayQuantity,
  groupPantryRef,
  isoDay,
  itemErrorResponse,
  limitParam,
  personalPantryRef,
  toKitchenItem,
  wastePolicyOf,
} from "../pantry.js";
import {
  DEFAULT_MOVES_LIMIT,
  DEFAULT_USUALS_LIMIT,
  MAX_MOVES_LIMIT,
  MAX_USUALS_LIMIT,
  insufficientStock,
  parseUse,
  parseWaste,
  quantityOf,
  restoredItem,
  stockErrorResponse,
  takeStock,
  toStockMove,
  undoMove,
  useAmount,
} from "../stock.js";
import { tzOffsetParam, usualNow, usualsBucket } from "../usuals.js";
import { Fields } from "../validate.js";

// Using the caller's own pantry, and moving an item out of it:
//
//   POST /v1/kitchen/me/items/{itm}/uses       use some (a stock move: no ledger)
//   POST /v1/kitchen/me/items/{itm}/waste      waste some, or everything left (a stock move)
//   POST /v1/kitchen/me/items/{itm}/transfer   move it into a group's pantry (kitchen.item.create there)
//   GET  /v1/kitchen/me/items/{itm}/moves      its history, newest first
//   POST /v1/kitchen/me/moves/{mov}/undo       put back the latest use or waste
//   GET  /v1/kitchen/me/usuals                 what the caller often uses, across every pantry they may use,
//                                              by food and by time of day (?tzOffset=, PN-2)
//
// A personal pantry belongs to its owner (design.md §6): every read and write
// is keyed by the caller's subject, so anyone else's item or move is the
// opaque 404, and nothing here asks the policy engine — except a transfer,
// which writes to a group. A personal item's uses still charge its price
// (`cost_taken`), so what is left of it is worth what is left of its price.

function owner(ctx: RequestContext): KitchenPantryOwner {
  return { kind: "user", subjectId: ctx.actor.subjectId };
}

/**
 * 201 with the item as it is now (in the caller's pantry, with its measures —
 * `known` when the write read them already, else read here), and the move.
 * The stock check (PN-4) answers with it too.
 */
export async function moved(
  ctx: RequestContext,
  repo: KitchenRepository,
  result: StockMoved,
  known: MeasureBook | null = null,
): Promise<Response> {
  const measures = known ?? (await readMeasures(ctx, repo, [result.item]));
  if (!measures) return unavailable(ctx.requestId);
  return successResponse<StockMoveResponse>(
    {
      item: toKitchenItem(result.item, personalPantryRef(), null, isoDay(ctx.now()), measures(result.item)),
      move: toStockMove(result.move, result.item),
      txn: null,
    },
    ctx.requestId,
    201,
  );
}

/** A use or waste of a personal item to write, from the item as just read. */
export interface PersonalTake {
  qtyMilli: number;
  unit: string;
  idemKey: string;
  /** `check` when a stock check writes it (PN-4); absent when it is logged directly. */
  via?: KitchenStockMoveVia | null;
}

/**
 * The write a use of the caller's own item makes (CP-11): a move only — a
 * personal pantry has no ledger — that still charges the item's price
 * (`cost_taken`). …/uses and the stock check's `me` (PN-4) write it.
 */
export function planPersonalUse(
  ctx: RequestContext,
  item: KitchenItemRecord,
  take: PersonalTake & { label: string | null },
): TakeStockInput {
  const actor = ctx.actor.subjectId;
  return {
    owner: owner(ctx),
    itemId: item.id as Uuid,
    expectedVersion: item.version,
    move: {
      id: asUuid(crypto.randomUUID()),
      kind: "use",
      qtyMilli: take.qtyMilli,
      // A measure only decides how much is taken; the cost is any use's.
      costMinor: costOfUse(item, take.qtyMilli),
      unit: take.unit,
      label: take.label,
      consumers: [actor],
      actor,
      idemKey: take.idemKey,
      now: ctx.now(),
      via: take.via ?? null,
    },
  };
}

/**
 * The write wasting some of the caller's own item makes (CP-11): a move
 * only — its owner absorbs the loss. Nothing (or more than is left) is 409
 * `insufficient_stock`. …/waste and the stock check's `waste` (PN-4) write it.
 */
export function planPersonalWaste(ctx: RequestContext, item: KitchenItemRecord, take: PersonalTake): TakeStockInput | Response {
  const { qtyMilli, unit } = take;
  if (qtyMilli === 0 || qtyMilli > item.qtyLeftMilli) return insufficientStock(ctx.requestId, item.qtyLeftMilli);
  return {
    owner: owner(ctx),
    itemId: item.id as Uuid,
    expectedVersion: item.version,
    move: {
      id: asUuid(crypto.randomUUID()),
      kind: "waste",
      qtyMilli,
      costMinor: costOfUse(item, qtyMilli),
      unit,
      consumers: null,
      actor: ctx.actor.subjectId,
      idemKey: take.idemKey,
      now: ctx.now(),
      via: take.via ?? null,
    },
  };
}

export async function handleUseMyItem(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const itemId = parsePublicId("itm", params[0]!);
  if (!itemId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const parsed = parseUse(body, { group: false });
  if (!parsed.ok) return validationError(ctx.requestId, parsed.fields);
  const use = parsed.value;

  return withKitchenRepo(ctx, async (repo) => {
    // A use in a measure (SM-13) reads the item's measures to know how much it takes.
    let measures: MeasureBook | null = null;
    const result = await takeStock(ctx, repo, { owner: owner(ctx), itemId, kind: "use", idemKey: idem.key }, async (item) => {
      const qty = await useAmount(ctx.requestId, item, use, async () => (measures = await readMeasures(ctx, repo, [item])));
      if (qty instanceof Response) return qty;
      return planPersonalUse(ctx, item, { ...qty, idemKey: idem.key });
    });
    return result instanceof Response ? result : moved(ctx, repo, result, measures);
  });
}

export async function handleWasteMyItem(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const itemId = parsePublicId("itm", params[0]!);
  if (!itemId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const body = await readJsonObject(request, { optional: true });
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object, or empty"] });
  const parsed = parseWaste(body);
  if (!parsed.ok) return validationError(ctx.requestId, parsed.fields);
  const waste = parsed.value;

  return withKitchenRepo(ctx, async (repo) => {
    const result = await takeStock(ctx, repo, { owner: owner(ctx), itemId, kind: "waste", idemKey: idem.key }, async (item) => {
      let qtyMilli = item.qtyLeftMilli;
      let unit = item.displayUnit;
      if (waste.quantity !== null) {
        const qty = quantityOf(item, waste.quantity, waste.unit);
        if (!qty.ok) return validationError(ctx.requestId, qty.fields);
        ({ qtyMilli, unit } = qty.value);
      }
      return planPersonalWaste(ctx, item, { qtyMilli, unit, idemKey: idem.key });
    });
    return result instanceof Response ? result : moved(ctx, repo, result);
  });
}

/** The caller's groups, by name; null when membership could not be read. */
async function myGroups(ctx: RequestContext): Promise<MemberGroup[] | null> {
  const result = await ctx.timings.measure("groups", () => ctx.groups.of(ctx.actor.subjectId));
  return result.ok ? result.groups : null;
}

/** Nothing of it taken and nothing charged: what a transfer requires. */
function isUnused(item: KitchenItemRecord): boolean {
  return item.state === "active" && item.qtyLeftMilli === item.qtyBoughtMilli && item.costTakenMinor === 0;
}

export async function handleTransferMyItem(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const itemId = parsePublicId("itm", params[0]!);
  if (!itemId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const orgId = typeof body.orgId === "string" ? parseOrgPublicId(body.orgId) : null;
  if (!orgId) return validationError(ctx.requestId, { orgId: ["Must be a group's org_ id"] });

  // Moving an item into a group adds it to that group's pantry.
  const denied = await ctx.timings.measure("authz", () =>
    requireOrgAction(ctx.env, ctx.requestId, ctx.actor, orgId, "kitchen.item.create"),
  );
  if (denied) return denied;
  const groups = await myGroups(ctx);
  if (!groups) return unavailable(ctx.requestId);
  const group = groups.find((g) => g.orgId === orgId);
  if (!group) return notFound(ctx.requestId);

  const groupCtx: OrgContext = { ...ctx, orgId };
  const into: KitchenPantryOwner = { kind: "group", orgId };
  const actor = ctx.actor.subjectId;

  return withKitchenRepo(ctx, async (repo) => {
    const settings = await ctx.timings.measure("db", () => repo.getGroupSettings(orgId));
    if (!settings.ok) return unavailable(ctx.requestId);
    const currency = settings.value?.currency ?? DEFAULT_KITCHEN_CURRENCY;
    // In the group, the item reads the group's measures for its name (SM-13).
    const respond = async (result: StockMoved): Promise<Response> => {
      const measures = await readMeasures(ctx, repo, [result.item]);
      if (!measures) return unavailable(ctx.requestId);
      return successResponse<StockMoveResponse>(
        {
          item: toKitchenItem(result.item, groupPantryRef(group), wastePolicyOf(settings.value), isoDay(ctx.now()), measures(result.item)),
          move: toStockMove(result.move, result.item),
          txn: null,
        },
        ctx.requestId,
        201,
      );
    };

    for (let attempt = 0; ; attempt += 1) {
      const found = await ctx.timings.measure("db", () => repo.getItem(owner(ctx), itemId));
      if (!found.ok) {
        if (found.error.kind !== "not_found") return itemErrorResponse(ctx.requestId, found.error);
        // Gone from my pantry: this very request may already have moved it.
        const prior = await ctx.timings.measure("db", () => repo.getMoveByIdemKey(into, itemId, idem.key));
        if (prior.ok && prior.value?.kind === "transfer" && prior.value.actor === actor) {
          const item = await ctx.timings.measure("db", () => repo.getItem(into, itemId));
          if (item.ok) return respond({ item: item.value, move: prior.value, txn: null, replayed: true });
        }
        return notFound(ctx.requestId);
      }
      const item = found.value;
      if (!isUnused(item)) return itemErrorResponse(ctx.requestId, { kind: "item_used" });
      if (item.currency !== currency) {
        return unprocessable(ctx.requestId, `The group counts in ${currency}`, KITCHEN_ERROR_REASONS.CURRENCY_MISMATCH, {
          currency,
        });
      }

      const moveId = asUuid(crypto.randomUUID());
      const what = formatQuantity(item.qtyLeftMilli, item.dimension, item.displayUnit);
      const result = await ctx.timings.measure("db", () =>
        repo.transferItem({
          item,
          orgId,
          currency,
          move: { id: moveId, actor, idemKey: idem.key, now: ctx.now() },
          audit: ledgerAudit(groupCtx, {
            type: "kitchen.item.transferred",
            subjectKind: "kitchen_item",
            subjectId: item.id,
            idemKey: idem.key,
            description:
              `Item ${toPublicId("itm", item.id)} "${item.name}" (${what}, ${formatMinor(item.priceMinor, item.currency)}) ` +
              `moved from ${actor}'s pantry, paid by ${actor}`,
            payload: {
              itemId: toPublicId("itm", item.id),
              moveId: toPublicId("mov", moveId),
              name: item.name,
              qtyMilli: item.qtyLeftMilli,
              displayUnit: item.displayUnit,
              priceMinor: item.priceMinor,
              currency: item.currency,
              paidBy: actor,
            },
          }),
        }),
      );
      if (result.ok) {
        if (result.value.replayed && (result.value.move.kind !== "transfer" || result.value.move.actor !== actor)) {
          return idempotencyKeyReused(ctx.requestId);
        }
        return respond(result.value);
      }
      if (result.error.kind === "stale" && attempt === 0) continue;
      return stockErrorResponse(ctx.requestId, result.error);
    }
  });
}

export async function handleMyItemMoves(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const itemId = parsePublicId("itm", params[0]!);
  if (!itemId) return notFound(ctx.requestId);
  const fields = new Fields();
  const limit = limitParam(fields, new URL(request.url), DEFAULT_MOVES_LIMIT, MAX_MOVES_LIMIT);
  if (!fields.ok) return validationError(ctx.requestId, fields.errors);

  return withKitchenRepo(ctx, async (repo) => {
    const found = await ctx.timings.measure("db", () => repo.getItem(owner(ctx), itemId));
    if (!found.ok) return itemErrorResponse(ctx.requestId, found.error);
    const moves = await ctx.timings.measure("db", () => repo.listMoves(owner(ctx), itemId, limit));
    if (!moves.ok) return unavailable(ctx.requestId);
    return successResponse<MovesResponse>({ moves: moves.value.map((m) => toStockMove(m, found.value)) }, ctx.requestId);
  });
}

export async function handleUndoMyMove(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const moveId = parsePublicId("mov", params[0]!);
  if (!moveId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;

  return withKitchenRepo(ctx, async (repo) => {
    // The move is read through the caller's own pantry: that is the check.
    const result = await undoMove(ctx, repo, {
      owner: owner(ctx),
      moveId,
      idemKey: idem.key,
      authorize: () => Promise.resolve(null),
    });
    return result instanceof Response ? result : moved(ctx, repo, result);
  });
}

export async function handleEditMyMove(ctx: RequestContext, request: Request, params: readonly string[]): Promise<Response> {
  const moveId = parsePublicId("mov", params[0]!);
  if (!moveId) return notFound(ctx.requestId);
  const idem = requestIdempotencyKey(request, ctx.requestId);
  if (!idem.ok) return idem.response;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const parsed = parseUse(body, { group: false });
  if (!parsed.ok) return validationError(ctx.requestId, parsed.fields);
  const use = parsed.value;
  const actor = ctx.actor.subjectId;

  return withKitchenRepo(ctx, async (repo) => {
    for (let attempt = 0; ; attempt += 1) {
      const read = await ctx.timings.measure("db", () => repo.getMove(owner(ctx), moveId));
      if (!read.ok) return stockErrorResponse(ctx.requestId, read.error);
      const { move, item } = read.value;

      if (move.kind !== "use") return stockErrorResponse(ctx.requestId, { kind: "not_reversible" });
      if (move.undoneBy) {
        const prior = await ctx.timings.measure("db", () => repo.getMoveByIdemKey(owner(ctx), item.id as Uuid, idem.key));
        if (prior.ok && prior.value && prior.value.revises === move.id && prior.value.actor === actor) {
          const measures = await readMeasures(ctx, repo, [item]);
          if (!measures) return unavailable(ctx.requestId);
          return successResponse<EditMoveResponse>(
            {
              item: toKitchenItem(item, personalPantryRef(), null, isoDay(ctx.now()), measures(item)),
              move: toStockMove(prior.value, item),
              txn: null,
              replaced: toStockMove(move, item),
            },
            ctx.requestId,
            200,
          );
        }
        return stockErrorResponse(ctx.requestId, { kind: "already_undone", undoneBy: move.undoneBy });
      }

      const restored = restoredItem(item, move);
      let measures: MeasureBook | null = null;
      const qty = await useAmount(ctx.requestId, restored, use, async () => (measures = await readMeasures(ctx, repo, [item])));
      if (qty instanceof Response) return qty;

      const take = planPersonalUse(ctx, restored, { ...qty, idemKey: idem.key, via: move.via });
      const result = await ctx.timings.measure("db", () =>
        repo.editUse({
          owner: owner(ctx),
          original: move,
          originalTxn: null,
          expectedVersion: item.version,
          reversal: {
            moveId: asUuid(crypto.randomUUID()),
            txnId: asUuid(crypto.randomUUID()),
            title: "",
            txnIdemKey: `edit_rev:${idem.key}`,
          },
          take,
        }),
      );
      if (result.ok) {
        if (result.value.replayed && result.value.move.actor !== actor) return idempotencyKeyReused(ctx.requestId);
        const m = measures ?? (await readMeasures(ctx, repo, [result.value.item]));
        if (!m) return unavailable(ctx.requestId);
        return successResponse<EditMoveResponse>(
          {
            item: toKitchenItem(result.value.item, personalPantryRef(), null, isoDay(ctx.now()), m(result.value.item)),
            move: toStockMove(result.value.move, result.value.item),
            txn: null,
            replaced: toStockMove(result.value.replaced, result.value.item),
          },
          ctx.requestId,
          200,
        );
      }
      if (result.error.kind === "stale" && attempt === 0) continue;
      return stockErrorResponse(ctx.requestId, result.error);
    }
  });
}

const DAY_MS = 86_400_000;

export async function handleUsuals(ctx: RequestContext, request: Request): Promise<Response> {
  const fields = new Fields();
  const url = new URL(request.url);
  const limit = limitParam(fields, url, DEFAULT_USUALS_LIMIT, MAX_USUALS_LIMIT);
  // By time of day, in the caller's zone (PN-2).
  const tzOffset = tzOffsetParam(fields, url);
  if (!fields.ok) return validationError(ctx.requestId, fields.errors);
  const { bucket, query: inBucket } = usualsBucket(ctx.now(), tzOffset);
  const groups = await myGroups(ctx);
  if (!groups) return unavailable(ctx.requestId);
  // Only what the caller may still use: their own pantry, and groups where
  // their role holds kitchen.item.use.
  const usable = new Map(groups.filter(canUseIn).map((g) => [g.orgId as string, g]));

  return withKitchenRepo(ctx, async (repo: KitchenRepository) => {
    const actor = ctx.actor.subjectId;
    const found = await ctx.timings.measure("db", () =>
      repo.usuals({
        subjectId: actor,
        ownerSubjectId: actor,
        orgIds: [...usable.keys()],
        since: new Date(ctx.now().getTime() - USUALS_DAYS * DAY_MS),
        limit,
        bucket: inBucket,
      }),
    );
    if (!found.ok) return unavailable(ctx.requestId);
    // Every usual's measures (SM-13), in one more statement.
    const measures = await readMeasures(ctx, repo, found.value.map((u) => u.item));
    if (!measures) return unavailable(ctx.requestId);
    const usuals: KitchenUsual[] = [];
    for (const usual of found.value) {
      const { item } = usual;
      const group = item.orgId ? usable.get(item.orgId) : undefined;
      if (item.orgId && !group) continue; // Not reachable: the scope only reads usable groups.
      const lastUnit = usual.lastUnit && isUnit(usual.lastUnit) ? usual.lastUnit : item.displayUnit;
      usuals.push({
        itemId: toPublicId("itm", item.id),
        name: item.name,
        pantry: group ? groupPantryRef(group) : personalPantryRef(),
        lastQtyMilli: usual.lastQtyMilli,
        lastQuantity: displayQuantity(usual.lastQtyMilli, lastUnit),
        lastUnit,
        lastLabel: usual.lastLabel,
        consumers: usual.lastConsumers ?? [actor],
        usedCount: usual.usedCount,
        lastUsedAt: usual.lastUsedAt.toISOString(),
        qtyLeftMilli: item.qtyLeftMilli,
        measures: measures(item),
        ...usualNow(usual, bucket, item, actor),
      });
    }
    return successResponse<UsualsResponse>({ usuals, bucket }, ctx.requestId);
  });
}
