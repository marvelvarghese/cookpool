"use client";

import { useQuery } from "@tanstack/react-query";
import type { KitchenBalances } from "@saas/contracts/kitchen";
import { wrap, type ApiErrorBody } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, type AsyncState } from "@/lib/query";

/** A kitchen's balances, read from SplitEco (SX-7) through kitchen-worker. */
export function useSplitecoBalances(orgId: string): AsyncState<KitchenBalances> {
  const { client } = useSession();
  const q = useQuery<KitchenBalances, ApiErrorBody>({
    queryKey: qk.kitchenSplitecoBalances(orgId),
    queryFn: async () => {
      const r = await wrap(() => client.kitchen.splitecoBalances(orgId));
      if (!r.ok) throw r.error;
      return r.data.balances;
    },
    retry: 1,
  });
  return { data: q.data ?? null, error: q.error ?? null, loading: q.isLoading, reload: () => void q.refetch() };
}
