import type { RosterMember } from "@saas/contracts/membership";

// Who is in a kitchen: read from its SplitEco group (SX-4), once per kitchen
// per request — see kitchen-groups.ts. This module keeps the names the
// handlers use.

export type { Roster, RosterResult } from "./kitchen-groups.js";

/** The roles that make someone part of a kitchen: SplitEco admin → admin, member → builder. */
export const GROUP_ROLES: ReadonlySet<string> = new Set(["admin", "builder"]);

/** The subject ids in `named` that are not in the group, each once, in the order named. */
export function notInGroup(members: readonly RosterMember[], named: readonly string[]): string[] {
  const inGroup = new Set(members.map((m) => m.subjectId));
  return [...new Set(named)].filter((id) => !inGroup.has(id));
}
