import type { KitchenAction } from "@saas/contracts/kitchen";
import type { Uuid } from "@saas/db/ids";
import type { MembershipFact, TenancyRole } from "@saas/contracts/policy";
import type { ActorContext, OrgContext, RequestContext } from "./context.js";
import { notFound, unauthenticated, unavailable } from "./http.js";
import { authorizeViaPolicy } from "./policy-client.js";

/**
 * The caller, from the headers api-edge sets after resolving the session or
 * API key. Null when either is missing: the route answers 401.
 */
export function resolveActor(request: Request): ActorContext | null {
  const subjectId = request.headers.get("x-actor-subject-id");
  const subjectType = request.headers.get("x-actor-subject-type");
  if (!subjectId || !subjectType) return null;
  return { subjectId, subjectType };
}

/**
 * May the caller take `action` in the kitchen `orgId`? `null` when allowed;
 * otherwise the Response to return as is.
 *
 * The caller's role comes from the kitchen's SplitEco group (SX-4): the
 * roster, read once per kitchen per request as the caller, says whether they
 * are in it and as what (SplitEco admin → admin, member → builder). That role
 * is handed to policy-worker as a role fact, so the decision is still the
 * policy engine's. Every denial — not a member, a role without the grant, a
 * failed read — is the opaque 404, so a caller outside a kitchen learns
 * nothing about it; a caller whose SplitEco connection is gone gets the 401
 * that ends their session. A missing policy or database binding is a 503.
 *
 * `orgId` is the decoded UUID, not the `org_…` public id: decode with
 * `parseOrgPublicId`.
 */
export async function requireOrgAction(
  ctx: Pick<RequestContext, "env" | "requestId" | "actor" | "roster">,
  orgId: Uuid,
  action: KitchenAction,
): Promise<Response | null> {
  const { env, requestId, actor } = ctx;
  if (!env.POLICY_WORKER || !env.PLATFORM_DB) return unavailable(requestId);

  const roster = await ctx.roster.members(orgId);
  if (!roster.ok) return roster.reason === "disconnected" ? unauthenticated(requestId) : notFound(requestId);
  const me = roster.members.find((m) => m.subjectId === actor.subjectId && m.subjectType === actor.subjectType);
  if (!me?.role) return notFound(requestId);
  const memberships: MembershipFact[] = [
    { kind: "role_assignment", role: me.role as TenancyRole, scope: { kind: "organization", orgId } },
  ];

  const decision = await authorizeViaPolicy(
    env.POLICY_WORKER,
    actor.subjectId,
    actor.subjectType,
    action,
    { kind: "organization", orgId },
    memberships,
    requestId,
  );
  return decision.allow ? null : notFound(requestId);
}

/** `requireOrgAction` for the request's own group, timed as `authz`. */
export function requireGroupAction(ctx: OrgContext, action: KitchenAction): Promise<Response | null> {
  return ctx.timings.measure("authz", () =>
    requireOrgAction(ctx, ctx.orgId, action),
  );
}

/**
 * Does the actor hold `action` in the request's group? For a finer check
 * AFTER `requireGroupAction` let the request in — "or an owner or admin" —
 * where a no is a 403 with a reason rather than the opaque 404: the caller
 * already knows the group. Any denial or failed hop is false.
 */
export async function groupAllows(ctx: OrgContext, action: KitchenAction): Promise<boolean> {
  return (await requireGroupAction(ctx, action)) === null;
}
