"use client";

import { useInfiniteQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ActivityPage, KitchenTxn } from "@saas/contracts/kitchen";
import { wrap, type ApiErrorBody } from "@/lib/api";
import { useSession } from "@/lib/session";
import { afterWrites, useApiQuery, qk } from "@/lib/query";
import { canManageGroup, canWriteInGroup, roleFromKitchen, type GroupRole } from "./groups";
import { useGroupMembers } from "./people-data";

/**
 * Cookpool's ledger reads and writes (CP-8), per group, through the CP-7 SDK.
 * Every read is cached under `qk.kitchenLedger(orgId)`, so one invalidation
 * after a write refreshes the feed, the balances and the plan together.
 */

const ACTIVITY_PAGE = 25;
/** The debts behind a plan read the whole feed: 100 a page, up to 5,000 entries. */
const ALL_PAGE = 100;
const ALL_MAX_PAGES = 50;

async function unwrap<T>(fn: () => Promise<T>): Promise<T> {
  const r = await wrap(fn);
  if (!r.ok) throw r.error;
  return r.data;
}

/** The group's activity, newest first, a page at a time ("Load more"). */
export function useActivityFeed(orgId: string) {
  const { client } = useSession();
  const qc = useQueryClient();
  return useInfiniteQuery<ActivityPage, ApiErrorBody>({
    queryKey: qk.kitchenActivity(orgId),
    queryFn: ({ pageParam }) => afterWrites(qc, qk.kitchenActivity(orgId), () => loadActivityPage(client, orgId, pageParam))(),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export interface AllActivity {
  txns: KitchenTxn[];
  /** More than the app reads at once: the debts shown are the newest ones only. */
  truncated: boolean;
}

/** The whole feed (for "Show the debts behind this"); only fetched when `enabled`. */
export function useAllActivity(orgId: string, enabled: boolean) {
  const { client } = useSession();
  return useApiQuery<AllActivity>(
    qk.kitchenActivityAll(orgId),
    () =>
      wrap(async () => {
        const txns: KitchenTxn[] = [];
        let cursor: string | null = null;
        for (let page = 0; page < ALL_MAX_PAGES; page++) {
          const res: ActivityPage = await client.kitchen.activity(
            orgId,
            cursor ? { cursor, limit: ALL_PAGE } : { limit: ALL_PAGE },
          );
          txns.push(...res.items);
          cursor = res.nextCursor;
          if (!cursor) return { txns, truncated: false };
        }
        return { txns, truncated: true };
      }),
    { enabled },
  );
}

type Client = ReturnType<typeof useSession>["client"];

/** Read one page of a group's activity, newest first. */
export function loadActivityPage(client: Client, orgId: string, cursor: unknown): Promise<ActivityPage> {
  return unwrap(() =>
    client.kitchen.activity(orgId, typeof cursor === "string" ? { cursor, limit: ACTIVITY_PAGE } : { limit: ACTIVITY_PAGE }),
  );
}

/**
 * Refresh everything the ledger shows for a group after a write — and the
 * cross-group reads (Home, People, a person's view), which add it up.
 */
export function refreshLedger(qc: QueryClient, orgId: string): void {
  void qc.invalidateQueries({ queryKey: qk.kitchenLedger(orgId) });
  void qc.invalidateQueries({ queryKey: qk.kitchenMe() });
}

/**
 * The signed-in person's role in a group, from the group's member list
 * (`…/kitchen/members`, which every member may read — CP-9). `canWrite` is
 * false for a viewer, who sees the ledger but adds, records, undoes and flags
 * nothing, and while the role is loading; if the list cannot be read, the
 * write actions show and the server stays the judge. Shares the members
 * cache with the group page.
 */
export function useGroupRole(orgId: string, myId: string | null) {
  const members = useGroupMembers(orgId);
  const me = myId ? members.data?.find((m) => m.subjectId === myId) : undefined;
  const role: GroupRole | null = me ? roleFromKitchen(me.role) : null;
  const roleKnown = role !== null || members.error !== null || (members.data !== null && !me);
  const canWrite = roleKnown && (role === null || canWriteInGroup(role));
  return { members, role, roleKnown, manager: canManageGroup(role), canWrite };
}

export { UNDO_MS } from "./undo";
