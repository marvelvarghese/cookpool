"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";

/**
 * Simplify debts, instantly. The switch used to wait for the save and then
 * for every Money read to come back before it moved: two round trips with no
 * sign anything happened. Now the group's cached detail flips at once (both
 * Money's group layer and Manage read it, qk.moneyGroup), the save runs
 * behind it, and Money reads again in the background (the plan changes, and
 * with it who owes whom). A failed save flips it back. A tap while a save is
 * in flight is ignored, so a quick double tap can't race two saves.
 */

/** The group detail with Simplify debts set to `on` (nothing else touched). */
export function withSimplify<T extends { settings: { simplifyDebts?: boolean } }>(detail: T, on: boolean): T {
  return { ...detail, settings: { ...detail.settings, simplifyDebts: on } };
}

/** How a tap ended: saved, failed (and undone), or ignored (no group yet, or a save already in flight). */
export type SimplifyResult = "saved" | "failed" | "ignored";

export function useSimplifyToggle(groupId: string | null): { set: (on: boolean) => Promise<SimplifyResult>; busy: boolean } {
  const qc = useQueryClient();
  const { client } = useSession();
  const [busy, setBusy] = React.useState(false);
  const pending = React.useRef(false);
  const set = React.useCallback(
    async (on: boolean): Promise<SimplifyResult> => {
      if (!groupId || pending.current) return "ignored";
      pending.current = true;
      setBusy(true);
      const key = qk.moneyGroup(groupId);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData(key);
      qc.setQueryData(key, (d: { settings: { simplifyDebts?: boolean } } | undefined) => (d ? withSimplify(d, on) : d));
      try {
        await client.spliteco.setGroupSettings(groupId, { simplifyDebts: on }, { idempotencyKey: crypto.randomUUID() });
        void qc.invalidateQueries({ queryKey: ["money"] });
        return "saved";
      } catch {
        qc.setQueryData(key, before);
        return "failed";
      } finally {
        pending.current = false;
        setBusy(false);
      }
    },
    [client, groupId, qc],
  );
  return { set, busy };
}
