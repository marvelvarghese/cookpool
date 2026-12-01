"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { KitchenRun } from "@saas/contracts/kitchen";
import { wrap, type ApiErrorBody } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, type AsyncState } from "@/lib/query";

/** A pending or waiting run is read again this often while on screen. */
export const RUN_POLL_MS = 15_000;

/** A run's way to SplitEco (SX-6): `runId` is the dish's `dsh_…` or the grocery run's `pur_…`. */
export function useRun(orgId: string | null, runId: string): AsyncState<KitchenRun> {
  const { client } = useSession();
  const q = useQuery<KitchenRun, ApiErrorBody>({
    queryKey: qk.kitchenRun(orgId ?? "", runId),
    enabled: orgId !== null,
    queryFn: async () => {
      const r = await wrap(() => client.kitchen.getRun(orgId!, runId));
      if (!r.ok) throw r.error;
      return r.data.run;
    },
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "pending" || s === "waiting" ? RUN_POLL_MS : false;
    },
  });
  return { data: q.data ?? null, error: q.error ?? null, loading: q.isLoading, reload: () => void q.refetch() };
}

/** Close (the starter) and Undo (anyone in the kitchen); each answer goes straight into the cache. */
export function useRunActions(orgId: string | null, runId: string) {
  const { client } = useSession();
  const qc = useQueryClient();
  const put = (run: KitchenRun) => qc.setQueryData(qk.kitchenRun(orgId ?? "", runId), run);
  return {
    close: async () => {
      if (!orgId) return null;
      const r = await wrap(() => client.kitchen.closeRun(orgId, runId));
      if (r.ok) put(r.data.run);
      return r;
    },
    undo: async () => {
      if (!orgId) return null;
      const r = await wrap(() => client.kitchen.undoRun(orgId, runId));
      if (r.ok) put(r.data.run);
      void qc.invalidateQueries({ queryKey: qk.kitchenDishes() });
      return r;
    },
  };
}
