"use client";

import { useQuery } from "@tanstack/react-query";
import type { KitchenBalances, KitchenPaymentHandle, KitchenSplitecoActivityResponse } from "@saas/contracts/kitchen";
import { wrap, type ApiErrorBody } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, type AsyncState } from "@/lib/query";

/** A kitchen's balances, read from SplitEco (SX-7) through kitchen-worker. */
export function useSplitecoBalances(orgId: string, enabled = true): AsyncState<KitchenBalances> {
  const { client } = useSession();
  const q = useQuery<KitchenBalances, ApiErrorBody>({
    queryKey: qk.kitchenSplitecoBalances(orgId),
    queryFn: async () => {
      const r = await wrap(() => client.kitchen.splitecoBalances(orgId));
      if (!r.ok) throw r.error;
      return r.data.balances;
    },
    enabled,
    retry: 1,
  });
  return { data: q.data ?? null, error: q.error ?? null, loading: q.isLoading, reload: () => void q.refetch() };
}

/** The kitchen's Cookpool-made expenses in SplitEco, with the caller's SplitEco id (KS-9). */
export function useSplitecoActivity(orgId: string, enabled = true): AsyncState<KitchenSplitecoActivityResponse> {
  const { client } = useSession();
  const q = useQuery<KitchenSplitecoActivityResponse, ApiErrorBody>({
    queryKey: qk.kitchenSplitecoActivity(orgId),
    queryFn: async () => {
      const r = await wrap(() => client.kitchen.splitecoActivity(orgId));
      if (!r.ok) throw r.error;
      return r.data;
    },
    enabled,
    retry: 1,
  });
  return { data: q.data ?? null, error: q.error ?? null, loading: q.isLoading, reload: () => void q.refetch() };
}

/** The group's UPI IDs in SplitEco, for Pay UPI (KS-9). [] when they can't be read: Pay UPI opens SplitEco then. */
export function useSplitecoPaymentHandles(orgId: string, enabled = true): KitchenPaymentHandle[] {
  const { client } = useSession();
  const q = useQuery<KitchenPaymentHandle[], ApiErrorBody>({
    queryKey: qk.kitchenSplitecoHandles(orgId),
    queryFn: async () => {
      const r = await wrap(() => client.kitchen.splitecoPaymentHandles(orgId));
      if (!r.ok) throw r.error;
      return r.data.handles;
    },
    enabled,
    retry: 1,
  });
  return q.data ?? [];
}
