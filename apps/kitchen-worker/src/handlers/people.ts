import type { GroupMembersResponse, KitchenGroupRole } from "@saas/contracts/kitchen";
import { requireGroupAction } from "../authz.js";
import type { OrgContext } from "../context.js";
import { successResponse, unavailable } from "../http.js";

// Who is in a group, by name (CP-9):
//
//   GET /v1/organizations/{org}/kitchen/members    (kitchen.pantry.read)
//
// The balances across groups and the "why" for one person went with
// Cookpool's money (cookpool-on-spliteco SX-2).

export async function handleGroupMembers(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.pantry.read");
  if (denied) return denied;

  const roster = await ctx.timings.measure("roster", () => ctx.roster.members(ctx.orgId));
  if (!roster.ok) return unavailable(ctx.requestId);
  const names = await ctx.timings.measure("identity", () =>
    ctx.people.names(roster.members.map((m) => m.subjectId)),
  );
  return successResponse<GroupMembersResponse>(
    {
      members: roster.members.map((m) => ({
        subjectId: m.subjectId,
        displayName: names.get(m.subjectId) ?? null,
        role: m.role as KitchenGroupRole,
        // A membership-worker older than CP-9 does not send these yet.
        memberId: typeof m.memberId === "string" ? m.memberId : null,
        joinedAt: typeof m.joinedAt === "string" ? m.joinedAt : null,
      })),
    },
    ctx.requestId,
  );
}
