// The SplitEco tab's reads (cookpool-shared-kitchen KS-9, design "Money rules").
//
//   GET /v1/organizations/{org}/kitchen/spliteco/activity          anyone in the kitchen
//   GET /v1/organizations/{org}/kitchen/spliteco/payment-handles   anyone in the kitchen
//
// Activity: the kitchen's group's Cookpool-made expenses in SplitEco
// (`?source=cookpool`), named from the group's roster. Payment handles:
// SplitEco's UPI IDs, kept to the group's members, for Pay UPI. Both are read
// as the caller and nothing is stored. There is no settle route: partner
// tokens cannot record payments; Got it opens SplitEco.

import type {
  KitchenActivityPerson,
  KitchenPaymentHandlesResponse,
  KitchenSplitecoActivity,
  KitchenSplitecoActivityResponse,
} from "@saas/contracts/kitchen";
import { requireGroupAction } from "../authz.js";
import type { OrgContext } from "../context.js";
import { notFound, successResponse } from "../http.js";
import { SPLITECO_SOURCE, type SplitecoExpense } from "../spliteco-client.js";
import { splitecoFailure } from "./kitchens.js";

/** One SplitEco expense as an activity row, named from the roster. Pure. */
export function activityOf(e: SplitecoExpense, names: ReadonlyMap<string, string>): KitchenSplitecoActivity {
  const person = (userId: string, amountMinor: number): KitchenActivityPerson => ({ splitecoUserId: userId, displayName: names.get(userId) ?? "", amountMinor });
  const byAmount = (a: KitchenActivityPerson, b: KitchenActivityPerson) => b.amountMinor - a.amountMinor;
  return {
    id: e.id,
    title: e.description,
    date: e.expenseDate ?? e.updatedAt.slice(0, 10),
    currency: e.currency,
    amountMinor: e.amountCents,
    paidBy: e.payers.filter((p) => p.paidCents > 0).map((p) => person(p.userId, p.paidCents)).sort(byAmount),
    usedBy: e.shares.filter((s) => s.owedCents > 0).map((s) => person(s.userId, s.owedCents)).sort(byAmount),
  };
}

/** GET …/kitchen/spliteco/activity */
export async function handleSplitecoActivity(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.ledger.read");
  if (denied) return denied;
  const link = await ctx.directory.kitchen(ctx.orgId);
  if (!link) return notFound(ctx.requestId);
  const spliteco = ctx.directory.spliteco.as(ctx.actor.subjectId);
  const [expenses, group, subs] = await Promise.all([
    spliteco.listOwnExpenses(link.splitecoGroupId),
    spliteco.getGroup(link.splitecoGroupId),
    ctx.directory.subsOf([ctx.actor.subjectId]),
  ]);
  if (!expenses.ok) return splitecoFailure(ctx.requestId, expenses.error);
  const names = new Map(group.ok ? group.value.members.map((m) => [m.userId, m.displayName]) : []);
  const activity = expenses.value
    .filter((e) => e.deletedAt === null && e.source === SPLITECO_SOURCE)
    .map((e) => activityOf(e, names))
    .sort((a, b) => b.date.localeCompare(a.date));
  return successResponse<KitchenSplitecoActivityResponse>({ activity, me: subs?.get(ctx.actor.subjectId) ?? null }, ctx.requestId);
}

/** GET …/kitchen/spliteco/payment-handles */
export async function handleSplitecoPaymentHandles(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.ledger.read");
  if (denied) return denied;
  const link = await ctx.directory.kitchen(ctx.orgId);
  if (!link) return notFound(ctx.requestId);
  const spliteco = ctx.directory.spliteco.as(ctx.actor.subjectId);
  const [handles, group] = await Promise.all([spliteco.paymentHandles(), spliteco.getGroup(link.splitecoGroupId)]);
  if (!handles.ok) return splitecoFailure(ctx.requestId, handles.error);
  if (!group.ok) return splitecoFailure(ctx.requestId, group.error);
  const members = new Set(group.value.members.map((m) => m.userId));
  return successResponse<KitchenPaymentHandlesResponse>(
    { handles: handles.value.filter((h) => members.has(h.userId)).map((h) => ({ splitecoUserId: h.userId, upiId: h.upiId })) },
    ctx.requestId,
  );
}
