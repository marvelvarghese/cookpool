import { membersResponse } from "./kitchens.js";
import { requireGroupAction } from "../authz.js";
import type { OrgContext } from "../context.js";
import { unavailable } from "../http.js";

// Who is in a group, by name (CP-9):
//
//   GET /v1/organizations/{org}/kitchen/members    (kitchen.pantry.read)
//
// The balances across groups and the "why" for one person went with
// Cookpool's money (cookpool-on-spliteco SX-2).

export async function handleGroupMembers(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.pantry.read");
  if (denied) return denied;

  // The kitchen's SplitEco group's members (SX-4), read once by the check above.
  const roster = await ctx.timings.measure("roster", () => ctx.roster.members(ctx.orgId));
  if (!roster.ok) return unavailable(ctx.requestId);
  return membersResponse(ctx, roster.members);
}
