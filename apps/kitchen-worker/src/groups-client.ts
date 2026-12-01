// Every kitchen a person is in: the SplitEco groups they are a member of that
// are linked to a kitchen (SX-4), once per person per request — see
// kitchen-groups.ts. The all-pantries view and search read every pantry the
// caller can reach: their own, and each kitchen's.

export type { Groups, GroupsResult, MemberGroup } from "./kitchen-groups.js";

/**
 * The roles whose grant holds `kitchen.item.use` (design.md §6): both a
 * kitchen has (SplitEco admin and member). The cross-pantry reads say from
 * this which items the caller may use (`canUse`, `usable=1`) without a policy
 * hop per group; every write still asks the policy engine.
 */
export const USE_ROLES: ReadonlySet<string> = new Set(["owner", "admin", "builder"]);

/** May someone with this membership use the group's items? */
export function canUseIn(group: { role: string }): boolean {
  return USE_ROLES.has(group.role);
}
