"use client";

import * as React from "react";
import type { GroupMembersResponse, KitchenMember, MyBalancesResponse, MyGroupBalance, PersonBalance } from "@saas/contracts/kitchen";
import { wrap, type ApiResult } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useApiQuery, qk } from "@/lib/query";
import { roleFromKitchen, type GroupRole } from "./groups";
import type { MemberNames } from "./members";
import { mergeNames, namesFromBalances } from "./people";

/**
 * Cookpool's people reads (CP-9), through the SDK: the caller's balances
 * across every group (Home, People, Settle up's All groups, the Groups list),
 * the "why" for one person, and a group's members by name and role. The two
 * personal reads live under `qk.kitchenMe()`, which `refreshLedger` also
 * invalidates, so a payment anywhere refreshes them.
 */

/**
 * Your groups and the people in them, with no money (SX-2:
 * Cookpool's ledger and GET /v1/kitchen/me/balances are gone; balances
 * come back from SplitEco in SX6). Built from your organizations and each
 * group's members and currency, in the old response's shape so names, roles and member
 * counts keep working: every balance is zero and there are no totals.
 */
export function loadMyBalances(client: Client): Promise<ApiResult<MyBalancesResponse>> {
  return wrap(async () => {
    const [{ organizations }, { user }] = await Promise.all([client.organizations.list(), client.auth.getProfile()]);
    const rosters = await Promise.all(
      // A group whose roster can't be read is left out, as the old read left out groups without a kitchen role.
      organizations.map(async (org) => {
        try {
          const [{ members }, settings] = await Promise.all([client.kitchen.groupMembers(org.id), client.kitchen.getSettings(org.id)]);
          return { org, members, currency: settings.currency };
        } catch {
          return { org, members: [], currency: "" };
        }
      }),
    );
    const groups: MyGroupBalance[] = [];
    const people = new Map<string, PersonBalance>();
    for (const { org, members, currency } of rosters) {
      const me = members.find((m) => m.subjectId === user.id);
      if (!me) continue;
      groups.push({ orgId: org.id, slug: org.slug, name: org.name, currency, balanceMinor: 0, role: me.role, memberCount: members.length });
      for (const m of members) {
        if (m.subjectId === user.id) continue;
        const p = people.get(m.subjectId) ?? { subjectId: m.subjectId, displayName: m.displayName, groups: [] };
        p.groups.push({ orgId: org.id, slug: org.slug, name: org.name, currency, netMinor: 0 });
        people.set(m.subjectId, p);
      }
    }
    const sorted = [...people.values()].sort((a, b) => (a.displayName ?? "").localeCompare(b.displayName ?? ""));
    return { groups, people: sorted, totals: [] };
  });
}

export function useMyBalances() {
  const { client } = useSession();
  return useApiQuery<MyBalancesResponse>(qk.kitchenMyBalances(), () => loadMyBalances(client));
}

type Client = ReturnType<typeof useSession>["client"];

/** Read a group's members (oldest first), by name and role. */
export function loadMembers(client: Client, orgId: string): Promise<ApiResult<KitchenMember[]>> {
  return wrap(async () => (await client.kitchen.groupMembers(orgId)).members);
}

/** A group's members (oldest first), by name and role — every member may read it. */
export function useGroupMembers(orgId: string) {
  const { client } = useSession();
  return useApiQuery<GroupMembersResponse["members"]>(qk.kitchenMembers(orgId), () => loadMembers(client, orgId));
}

/**
 * The names the app labels people with: everyone you share a group with
 * (from the cross-group read), plus `extra` (a group's member list, when a
 * screen has it). Ids without a name fall back to "Member · 3f9a".
 */
export function useMemberNames(extra?: readonly { subjectId: string; displayName: string | null }[] | null): MemberNames {
  const balances = useMyBalances();
  return React.useMemo(
    () => mergeNames(namesFromBalances(balances.data), (extra ?? []).map((m) => [m.subjectId, m.displayName] as const)),
    [balances.data, extra],
  );
}

/** Your role in each of your groups, by `org_…` id (from the cross-group read). */
export function useMyRoles(): { roles: Map<string, GroupRole>; loading: boolean } {
  const balances = useMyBalances();
  const roles = React.useMemo(() => {
    const out = new Map<string, GroupRole>();
    for (const g of balances.data?.groups ?? []) {
      const role = roleFromKitchen(g.role);
      if (role) out.set(g.orgId, role);
    }
    return out;
  }, [balances.data]);
  return { roles, loading: balances.loading };
}
