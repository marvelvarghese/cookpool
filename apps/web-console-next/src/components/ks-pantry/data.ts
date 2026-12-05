"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Pantry } from "@saas/contracts/kitchen";
import { wrap, type ApiResult } from "@/lib/api";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";
import { useProfile } from "@/components/kitchen/data";
import { useMembersOf, usePantryItems, refreshPantry } from "@/components/kitchen/pantry-data";
import { useMemberNames } from "@/components/kitchen/people-data";
import { memberLabel } from "@/components/kitchen/members";
import { pantryKey } from "@/components/kitchen/pantry";
import { createBody, listBody, mergeCatalogue, type KsAddDraft, type KsCatalogueItem } from "./catalogue";

/** Where an add goes: the pantry (create an item) or its shopping list (KS-8's Shop "+ Item"). */
export type KsAddTarget = "pantry" | "list";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** You and the kitchen's members ({id, label}); just you in your own pantry. */
export function useKsKitchenPeople(kitchen: Pantry | null) {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const orgId = kitchen?.kind === "group" ? kitchen.orgId : null;
  const members = useMembersOf(orgId);
  const names = useMemberNames(members.data);
  const people = React.useMemo(() => {
    const ids = orgId ? (members.data ?? []).map((m) => m.subjectId) : [];
    if (meId && !ids.includes(meId)) ids.unshift(meId);
    return ids.map((id) => ({ id, label: memberLabel(id, meId, names) }));
  }, [orgId, members.data, meId, names]);
  return { meId, people };
}

/** The catalogue merged with the kitchen's past items. */
export function useKsCatalogue(kitchen: Pantry | null, enabled: boolean): KsCatalogueItem[] {
  const items = usePantryItems(kitchen ? pantryKey(kitchen) : "all", enabled);
  return React.useMemo(
    () =>
      mergeCatalogue(
        (items.data?.items ?? []).map((i) => ({
          name: i.name,
          category: i.category,
          unit: i.displayUnit,
          quantity: i.qtyBought,
          priceMinor: i.priceMinor,
        })),
      ),
    [items.data],
  );
}

/** Add drafts to the kitchen (pantry items, or shopping-list lines with `target="list"`). */
export function useKsAddDrafts(kitchen: Pantry | null, target: KsAddTarget) {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (drafts: readonly KsAddDraft[]): Promise<{ added: number; failed: ApiResult<unknown>[] }> => {
      const orgId = kitchen?.kind === "group" ? kitchen.orgId : null;
      const today = todayIso();
      const results = await Promise.all(
        drafts.map((d) => {
          const opts = { idempotencyKey: crypto.randomUUID() };
          if (target === "list") return wrap(() => client.kitchen.addShoppingItem(orgId, listBody(d), opts));
          const body = createBody(d, { today, group: orgId !== null, currency: kitchen?.currency ?? "INR" });
          if (orgId) return wrap(() => client.kitchen.createGroupItem(orgId, body, opts));
          return wrap(() => client.kitchen.createPersonalItem(body, opts));
        }),
      );
      if (target === "list") void qc.invalidateQueries({ queryKey: qk.kitchenStaples() });
      else refreshPantry(qc, orgId);
      const failed = results.filter((r) => !r.ok);
      return { added: results.length - failed.length, failed };
    },
    [client, qc, kitchen, target],
  );
}
