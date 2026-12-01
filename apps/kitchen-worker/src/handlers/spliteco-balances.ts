// A kitchen's balances, from SplitEco (cookpool-on-spliteco SX-7, design §6).
//
//   GET /v1/organizations/{org}/kitchen/spliteco/balances   anyone in the kitchen
//
// One read of SplitEco's `GET …/groups/{id}/balances` for the kitchen's group,
// as the caller, shaped from where they stand: what they owe, what they are
// owed, who with, and everyone's net. Nothing is stored. There is no settle
// up here: the answer's `splitecoUrl` opens the group in SplitEco.

import type {
  KitchenBalanceAmount,
  KitchenBalancePerson,
  KitchenBalances,
  KitchenBalancesResponse,
  KitchenBalanceWithYou,
} from "@saas/contracts/kitchen";
import { requireGroupAction } from "../authz.js";
import type { OrgContext } from "../context.js";
import { notFound, successResponse, unavailable } from "../http.js";
import type { SplitecoGroupBalances } from "../spliteco-client.js";
import { splitecoGroupUrl } from "../spliteco-links.js";
import { splitecoFailure } from "./kitchens.js";

/** The balances as the caller (`me`, their SplitEco sub) sees them. Pure. */
export function balancesFor(
  read: SplitecoGroupBalances,
  me: string | null,
  usersBySub: ReadonlyMap<string, string>,
  splitecoUrl: string | null,
): KitchenBalances {
  const name = new Map(read.members.map((m) => [m.userId, m.displayName]));
  const amounts = (list: Array<{ currency: string; amountCents: number }>): KitchenBalanceAmount[] =>
    list.filter((a) => a.amountCents !== 0).map((a) => ({ currency: a.currency, amountMinor: a.amountCents }));
  const mine = amounts(read.members.find((m) => m.userId === me)?.balances ?? []);
  const people: KitchenBalancePerson[] = read.members
    .map((m) => ({
      splitecoUserId: m.userId,
      subjectId: usersBySub.get(m.userId) ?? null,
      displayName: m.displayName,
      isMe: m.userId === me,
      net: amounts(m.balances),
    }))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe));
  const withYou: KitchenBalanceWithYou[] = [];
  for (const t of read.transfers) {
    if (t.amountCents <= 0 || (t.fromUserId !== me && t.toUserId !== me)) continue;
    const other = t.fromUserId === me ? t.toUserId : t.fromUserId;
    withYou.push({
      splitecoUserId: other,
      subjectId: usersBySub.get(other) ?? null,
      displayName: name.get(other) ?? "",
      direction: t.fromUserId === me ? "you_owe" : "owes_you",
      currency: t.currency,
      amountMinor: t.amountCents,
    });
  }
  return {
    youOwe: mine.filter((a) => a.amountMinor < 0).map((a) => ({ currency: a.currency, amountMinor: -a.amountMinor })),
    youAreOwed: mine.filter((a) => a.amountMinor > 0),
    withYou,
    people,
    splitecoUrl,
  };
}

/** GET …/kitchen/spliteco/balances */
export async function handleSplitecoBalances(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.ledger.read");
  if (denied) return denied;
  const link = await ctx.directory.kitchen(ctx.orgId);
  if (!link) return notFound(ctx.requestId);
  const spliteco = ctx.directory.spliteco.as(ctx.actor.subjectId);
  const read = await spliteco.groupBalances(link.splitecoGroupId);
  if (!read.ok) return splitecoFailure(ctx.requestId, read.error);
  const [subs, home] = await Promise.all([ctx.directory.subsOf([ctx.actor.subjectId]), spliteco.home()]);
  const users = await ctx.directory.usersOf(read.value.members.map((m) => m.userId));
  if (!subs) return unavailable(ctx.requestId);
  const url = splitecoGroupUrl(ctx.env, home.ok ? home.value.slug : null, link.splitecoGroupId);
  return successResponse<KitchenBalancesResponse>(
    { balances: balancesFor(read.value, subs.get(ctx.actor.subjectId) ?? null, users ?? new Map(), url) },
    ctx.requestId,
  );
}
