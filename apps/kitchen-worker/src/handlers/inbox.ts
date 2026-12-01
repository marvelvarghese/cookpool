import {
  INBOX_EXPIRED_DAYS,
  INBOX_USE_SOON_DAYS,
  INBOX_USE_SOON_MAX,
  USUALS_DAYS,
  type InboxItem,
  type InboxResponse,
} from "@saas/contracts/kitchen";
import type { KitchenUsualRecord } from "@saas/db/kitchen";
import type { RequestContext } from "../context.js";
import { withKitchenRepo } from "../db.js";
import { CLAIM_ROLES } from "../emails.js";
import { canUseIn, type MemberGroup } from "../groups-client.js";
import type { DisplayName } from "../identity-client.js";
import { successResponse, unavailable } from "../http.js";
import {
  INBOX_DISHES_LIMIT,
  INBOX_USUALS_LIMIT,
  claimDishItem,
  countsOf,
  finalizeDishItem,
  inOrder,
  isClaimable,
  isFinalizable,
  useSoonItem,
} from "../inbox.js";
import { addDays, isoDay } from "../pantry.js";
import { readMyAsks } from "./asks.js";

// GET /v1/kitchen/me/inbox — Home's inbox (CP-19): dishes to claim or
// finalize and items to use soon, most urgent first (InboxResponse in
// @saas/contracts/kitchen). Payments owed, open flags and split reminders
// went with Cookpool's money (cookpool-on-spliteco SX-2): `splitReminders`
// is always empty and no payment_due or flag item is listed.
//
// Like the other cross-group reads, "the caller's groups" is membership's
// answer, and the role it gives decides what they may act on (claim, use,
// finalize) instead of one policy hop per group; every action the cards lead
// to still goes through the policy engine. Nothing outside those groups is
// read. A bounded number of reads (risks CP-S, CP-T). Server-Timing phases:
// groups, dishes, items, identity.
//
// Ask before use (PN-8): the pending asks the caller answers ride in `asks`,
// for the top of To do — one more statement beside the rest (and the roster
// of a group where an owner or admin answers for a buyer who has left).

const DAY_MS = 86_400_000;

export async function handleInbox(ctx: RequestContext): Promise<Response> {
  const read = await ctx.timings.measure("groups", () => ctx.groups.of(ctx.actor.subjectId));
  if (!read.ok) return unavailable(ctx.requestId);
  // By name, for a stable order.
  const groups = [...read.groups].sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
  const byOrg = new Map<string, MemberGroup>(groups.map((g) => [g.orgId, g]));
  const claimGroups = new Set<string>(groups.filter((g) => CLAIM_ROLES.has(g.role)).map((g) => g.orgId));
  const useGroups = groups.filter(canUseIn).map((g) => g.orgId);
  const me = ctx.actor.subjectId;
  const now = ctx.now();
  const today = isoDay(now);

  return withKitchenRepo(ctx, async (repo) => {
    const [[open, drafts], [soon, usuals], asks] = await Promise.all([
      ctx.timings.measure("dishes", () =>
        Promise.all([
          // The caller's own open dishes, and those open for claims where they may claim.
          repo.listDishes({ cook: me, orgIds: [...claimGroups], state: "open", cursor: null, limit: INBOX_DISHES_LIMIT }),
          repo.listDishes({ cook: me, orgIds: [], state: "draft", cursor: null, limit: INBOX_DISHES_LIMIT }),
        ]),
      ),
      ctx.timings.measure("items", () =>
        Promise.all([
          // Active items in the pantries the caller may use, soonest use-by first.
          repo.listItems({
            ownerSubjectId: me,
            orgIds: useGroups,
            q: null,
            expires: { from: addDays(today, -INBOX_EXPIRED_DAYS), to: addDays(today, INBOX_USE_SOON_DAYS) },
            cursor: null,
            limit: INBOX_USE_SOON_MAX,
          }),
          repo.usuals({
            subjectId: me,
            ownerSubjectId: me,
            orgIds: useGroups,
            since: new Date(now.getTime() - USUALS_DAYS * DAY_MS),
            limit: INBOX_USUALS_LIMIT,
          }),
        ]),
      ),
      // The asks the caller answers (PN-8), for the top of To do.
      readMyAsks(ctx, repo, groups, { mine: false }),
    ]);
    // A list that silently left something out would be wrong: any failed read is a 503.
    if (!open.ok || !drafts.ok || !soon.ok || !usuals.ok || !asks) return unavailable(ctx.requestId);

    const claims = open.value.dishes.filter((d) => isClaimable(d, me, claimGroups));
    const mine = [...open.value.dishes, ...drafts.value.dishes].filter((d) => isFinalizable(d, me, byOrg));

    // Everyone the cards name, in one lookup. Names are a nicety: a failed lookup names nobody.
    const named = [
      ...claims.map((d) => d.cook),
      ...(mine.length > 0 ? [me] : []),
    ];
    const names: ReadonlyMap<string, DisplayName> =
      named.length > 0 ? await ctx.timings.measure("identity", () => ctx.people.names(named)) : new Map();

    const usualOf = new Map<string, KitchenUsualRecord>(usuals.value.map((u) => [u.item.id, u]));
    const items: InboxItem[] = [
      ...soon.value.items.flatMap((record) => {
        // Only pantries the caller may use were read; an item somewhere else is never listed.
        const group = record.orgId ? byOrg.get(record.orgId) : undefined;
        if (record.orgId && (!group || !canUseIn(group))) return [];
        if (record.qtyLeftMilli <= 0 || !record.expiresOn) return [];
        return [useSoonItem(record, group ?? null, usualOf.get(record.id), today)];
      }),
      ...claims.map((d) => claimDishItem(d, byOrg, names)),
      ...mine.map((d) => finalizeDishItem(d, byOrg, names)),
    ];

    const ordered = inOrder(items, today);
    return successResponse<InboxResponse>(
      {
        items: ordered,
        counts: countsOf(ordered),
        asks: asks.toAnswer.map((ask) => ({ kind: "ask", ask })),
        splitReminders: [],
      },
      ctx.requestId,
    );
  });
}
