import {
  RESTOCK_FINISHED_DAYS,
  RESTOCK_LOW_PERCENT,
  RESTOCK_USUAL_DAYS,
  RESTOCK_USUAL_MIN_TIMES,
  type AiReceiptResponse,
} from "@saas/contracts/kitchen";
import { createSqlExecutor } from "@saas/db/d1";
import { createKitchenRepository, createPurchasesRepository } from "@saas/db/kitchen";
import type { RequestContext } from "../context.js";
import type { MemberGroup } from "../groups-client.js";
import { errorResponse, readJsonObject, successResponse, unavailable, validationError } from "../http.js";
import { addDays, isoDay } from "../pantry.js";
import { reachIn } from "../restock.js";
import { readPhoto } from "../ai/photo.js";
import { matchReceipt, type PastPurchase } from "../receipt-match.js";
import { readSplitecoReceipt } from "../receipt-read.js";
import { myGroups } from "./dishes.js";
import { splitecoFailure } from "./kitchens.js";

// Scan a receipt on a grocery run (cookpool-on-spliteco SX-7, design §6):
//
//   POST /v1/kitchen/me/ai/receipt   self: { image } → AiReceiptResponse; writes nothing
//
// The path and answer are cookpool-ai AI-3's, so the console's scan flow is
// unchanged, but the reading is SplitEco's: the photo goes to SplitEco's
// `POST …/splits/scan` as the caller (their token, SplitEco's limits), and
// Cookpool has no AI key. It is NOT behind COOKING_AI. The lines that come
// back are matched to the caller's history and the food list here, with no
// model (../receipt-match.ts, as before SX-2).
//
// In order: 422 on a bad photo (not a base64 JPEG or WebP, or over 1.5 MB);
// the caller's groups, restock names, item history and currencies; SplitEco
// reads the photo (its 429 `rate_limited` passes through; unreachable is 503,
// a photo that is not a receipt is 422 `not_a_receipt`); the food list is
// looked up for the lines in one read; the lines are matched. The image is
// never stored or logged.

const DAY_MS = 86_400_000;
/** How many names of the caller's history the matcher compares against. */
const HISTORY_LIMIT = 500;

export async function handleReceiptScan(ctx: RequestContext, request: Request): Promise<Response> {
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const photo = readPhoto(body.image);
  if (!photo.ok) return validationError(ctx.requestId, { image: photo.errors });
  if (!ctx.env.PLATFORM_DB) return unavailable(ctx.requestId);

  const groups = await myGroups(ctx);
  if (!groups) return unavailable(ctx.requestId);
  const byId = new Map<string, MemberGroup>(groups.map((g) => [g.orgId, g]));
  const orgIds = [...byId.keys()];
  const me = ctx.actor.subjectId;
  const now = ctx.now();

  const executor = createSqlExecutor(ctx.env.PLATFORM_DB);
  try {
    const kitchen = createKitchenRepository(executor);
    const purchases = createPurchasesRepository(executor);
    const [restock, history, settings] = await ctx.timings.measure("db", () =>
      Promise.all([
        purchases.restock({
          ownerSubjectId: me,
          orgIds,
          finishedSince: new Date(now.getTime() - RESTOCK_FINISHED_DAYS * DAY_MS),
          boughtSince: addDays(isoDay(now), -RESTOCK_USUAL_DAYS),
          lowPercent: RESTOCK_LOW_PERCENT,
          minTimes: RESTOCK_USUAL_MIN_TIMES,
        }),
        kitchen.itemHistory({ ownerSubjectId: me, orgIds, q: "", limit: HISTORY_LIMIT }),
        kitchen.listGroupSettings(orgIds),
      ]),
    );
    if (!restock.ok || !history.ok || !settings.ok) return unavailable(ctx.requestId);

    const scanned = await ctx.timings.measure("spliteco", () => ctx.directory.spliteco.as(me).scanReceipt(photo.image, photo.mediaType));
    if (!scanned.ok) {
      if (scanned.error.kind === "rate_limited") return errorResponse("rate_limited", scanned.error.message, 429, ctx.requestId, { reason: "spliteco_limit" });
      if (scanned.error.kind === "invalid") return validationError(ctx.requestId, { image: [scanned.error.message] });
      return splitecoFailure(ctx.requestId, scanned.error);
    }
    if (!scanned.value) {
      return errorResponse("validation_failed", "That photo doesn't look like a receipt", 422, ctx.requestId, {
        reason: "not_a_receipt",
        fields: { image: ["Must be a photo of a receipt"] },
      });
    }
    const read = readSplitecoReceipt(scanned.value);

    // Each purchase once (the restock read and the history share the newest records).
    const past = new Map<string, PastPurchase>();
    const add = (p: PastPurchase) => {
      const seen = past.get(p.record.id);
      if (!seen || seen.times < p.times) past.set(p.record.id, p);
    };
    for (const name of restock.value) add({ record: name.last, times: Math.max(1, name.boughtDays.length) });
    for (const h of history.value) add({ record: h.item, times: h.times });

    const names = [
      ...read.lines.flatMap((l) => (l.isFood ? [l.text, ...(l.name ? [l.name] : [])] : [])),
      ...[...past.values()].map((p) => p.record.name),
    ];
    const foods = await ctx.timings.measure("db", () => kitchen.matchFoods(names));
    if (!foods.ok) return unavailable(ctx.requestId);

    return successResponse<AiReceiptResponse>(
      matchReceipt({
        read,
        purchases: [...past.values()],
        foods: foods.value,
        reach: reachIn(byId),
        currencies: new Map(settings.value.map((s) => [s.orgId, s.currency])),
      }),
      ctx.requestId,
    );
  } finally {
    await executor.dispose();
  }
}
