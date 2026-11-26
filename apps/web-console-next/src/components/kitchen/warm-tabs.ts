"use client";

/**
 * cookpool-native NV-4: switching tabs never shows a skeleton.
 *
 * Once the first screen is up and the phone is idle, the four tabs' first
 * reads (Home, Kitchen, Money, You) are fetched into the very cache entries
 * those tabs read, a few at a time, so they never compete with the screen
 * you are on. Each read is skipped while what is cached is fresh
 * (`staleTime`), so a tab you have just seen costs nothing. The loaders are
 * the tabs' own (exported beside each hook), so the two cannot drift.
 *
 * Left out on purpose: reads keyed by what another read returns (a recipe by
 * id, a profile by handle), the time-of-day usuals, and anything about sign-in.
 */
import * as React from "react";
import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { qk } from "@/lib/query";
import type { ApiResult } from "@/lib/api";
import { useSession } from "@/lib/session";
import { newFrame } from "@/lib/features";
import { loadGroups } from "./data";
import { loadMyBalances } from "./people-data";
import { loadPantries, loadPantryItems } from "./pantry-data";
import { loadStaples } from "./kitchen-staples-data";
import { loadCookNow } from "./recipes-data";
import { loadInbox } from "./inbox-data";
import { loadAsks } from "./ask-data";
import { loadRestock } from "./restock-data";
import { loadDishesPage } from "./cooks-data";
import { loadMyCommunityProfile } from "./community-data";
import { MONEY_BALANCES_KEY, loadMoneyBalances, loadMoneyGroups } from "./money-native";

type Client = ReturnType<typeof useSession>["client"];

/** How long after the first screen the warm-up waits for the phone to be idle. */
export const WARM_AFTER_MS = 1200;
/** Reads in flight at once. */
export const WARM_AT_ONCE = 3;

export interface WarmRead {
  key: QueryKey;
  run: (qc: QueryClient) => Promise<unknown>;
}

const api = <T,>(client: Client, key: QueryKey, fn: (c: Client) => Promise<ApiResult<T>>): WarmRead => ({
  key,
  run: (qc) =>
    qc.prefetchQuery({
      queryKey: key,
      queryFn: async () => {
        const r = await fn(client);
        if (!r.ok) throw r.error;
        return r.data;
      },
    }),
});

/** The four tabs' first reads, in the order a person is likely to go: Kitchen, Money, Home, You. */
export function warmReads(client: Client): WarmRead[] {
  return [
    // Shared by every tab.
    api(client, qk.orgs(), loadGroups),
    api(client, qk.kitchenMyBalances(), loadMyBalances),
    api(client, qk.kitchenPantries(), loadPantries),
    api(client, qk.kitchenStaples(), loadStaples),
    api(client, qk.kitchenCookNow(), loadCookNow),
    // Kitchen.
    api(client, qk.kitchenPantryItems("all"), (c) => loadPantryItems(c, "all")),
    api(client, qk.kitchenRestock(), loadRestock),
    // Money (raw SDK results, as CanvasMoney reads them).
    { key: qk.moneyGroups(), run: (qc) => qc.prefetchQuery({ queryKey: qk.moneyGroups(), queryFn: () => loadMoneyGroups(client) }) },
    { key: MONEY_BALANCES_KEY, run: (qc) => qc.prefetchQuery({ queryKey: MONEY_BALANCES_KEY, queryFn: () => loadMoneyBalances(client) }) },
    // Home.
    api(client, qk.kitchenInbox(), loadInbox),
    api(client, qk.kitchenAsks(), loadAsks),
    {
      key: qk.kitchenMyDishes(),
      run: (qc) =>
        qc.prefetchInfiniteQuery({
          queryKey: qk.kitchenMyDishes(),
          queryFn: ({ pageParam }) => loadDishesPage(client, typeof pageParam === "string" ? pageParam : null),
          initialPageParam: null as string | null,
        }),
    },
    // You.
    api(client, qk.kitchenMyProfile(), loadMyCommunityProfile),
  ];
}

/** Run `reads`, `atOnce` at a time; a failure is the tab's own to show later, never the warm-up's. */
export async function warm(qc: QueryClient, reads: readonly WarmRead[], atOnce = WARM_AT_ONCE, live: () => boolean = () => true): Promise<void> {
  const queue = [...reads];
  const lane = async () => {
    for (let next = queue.shift(); next && live(); next = queue.shift()) await next.run(qc).catch(() => undefined);
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, queue.length) }, lane));
}

/** Warm the tabs once per session, after the first screen, when the phone is idle (new frame only). */
export function useWarmTabs(ready: boolean): void {
  const { client, token } = useSession();
  const qc = useQueryClient();
  React.useEffect(() => {
    if (!ready || !token || !newFrame()) return;
    let live = true;
    const start = () => void warm(qc, warmReads(client), WARM_AT_ONCE, () => live);
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const timer = setTimeout(() => (idle ? idle(start, { timeout: 2000 }) : start()), WARM_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ready, token, client, qc]);
}
