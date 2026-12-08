"use client";

import * as React from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { KitchenDish, KitchenTimer, RecipeMatchResponse, RecipeSummary, ReachableItem, UpdateRecipeRequest } from "@saas/contracts/kitchen";
import { wrap, type ApiResult } from "@/lib/api";
import { qk, useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { usePantries, usePantryItems } from "@/components/kitchen/pantry-data";
import { useKitchenView } from "@/components/kitchen/kitchen-view";
import { ALL_VIEW } from "@/components/kitchen/kitchen-staples";
import { pantryKey } from "@/components/kitchen/pantry";
import { useMyRecipes } from "@/components/kitchen/recipes-data";
import { useExploreRecipes } from "@/components/kitchen/recipe-travel-data";
import { refreshAfterDish } from "@/components/kitchen/dish-maker-data";
import { kitchenMatch, mergeRecipes, PERSONAL_KITCHEN, type CookEntry, type PricedItem, type StockItem } from "./cook";
import { CATALOGUE_RECIPES, matchCatalogueRecipe } from "./recipe-catalogue";

/**
 * The Cook tab's reads and writes (cookpool-shared-kitchen KS-6) over the
 * existing routes: the active kitchen (the pantry the device keeps, as
 * Pantry's picker sets it), recipes (yours and saved copies, your groups'),
 * each recipe's match (narrowed to the kitchen), the kitchen's items
 * (prices and stock), the worker's timers, a recipe edit and cooking a dish.
 */

export interface ActiveKitchen {
  /** `personal` or a group's `org_…`. */
  key: string;
  name: string;
}

/** The kitchen the device keeps; on All (or none kept), the first group's, else the personal pantry. */
export function useActiveKitchen(): ActiveKitchen | null {
  const pantries = usePantries();
  const [kept] = useKitchenView();
  const list = pantries.data;
  if (!list) return null;
  const chosen =
    (kept !== ALL_VIEW ? list.find((p) => pantryKey(p) === kept) : undefined) ?? list.find((p) => p.kind === "group") ?? list[0];
  if (!chosen) return { key: PERSONAL_KITCHEN, name: "My Personal Pantry" };
  return { key: pantryKey(chosen), name: chosen.kind === "personal" ? "My Personal Pantry" : chosen.name };
}

const ALL_KITCHEN_ITEMS = "all";

/** The kitchen's items by id, for prices (price ÷ total) and what is left. */
export function useKitchenStock(): { prices: Map<string, PricedItem>; stock: Map<string, StockItem>; loading: boolean } {
  const items = usePantryItems(ALL_KITCHEN_ITEMS);
  return React.useMemo(() => {
    const prices = new Map<string, PricedItem>();
    const stock = new Map<string, StockItem>();
    for (const i of (items.data?.items ?? []) as ReachableItem[]) {
      prices.set(i.id, { priceMinor: i.priceMinor, qtyBoughtMilli: i.qtyBoughtMilli });
      if (i.canUse) stock.set(i.id, { qtyLeftMilli: i.qtyLeftMilli, dimension: i.dimension });
    }
    return { prices, stock, loading: items.loading };
  }, [items.data, items.loading]);
}

/** Recipes for the list: yours and saved copies, your groups', and the built-in Kerala & Indian catalogue. */
export function useCookEntries(kitchen: string | null): { entries: (CookEntry & { recipe: RecipeSummary })[]; loading: boolean; error: string | null } {
  const { client } = useSession();
  const mine = useMyRecipes();
  const groups = useExploreRecipes("groups", "", "all");
  const pantryItems = usePantryItems(ALL_KITCHEN_ITEMS);
  const serverRecipes = React.useMemo(() => mergeRecipes<RecipeSummary>(mine.data, groups.data), [mine.data, groups.data]);
  const matches = useQueries({
    queries: serverRecipes.map((r) => ({
      queryKey: qk.kitchenRecipeMatch(r.id, 1000),
      queryFn: async () => {
        const res = await wrap(() => client.kitchen.recipeMatch(r.id, { f: 1000 }));
        if (!res.ok) throw res.error;
        return res.data;
      },
      retry: false,
      staleTime: 30_000,
    })),
  });
  const serverEntries = serverRecipes.map((recipe, i) => {
    const m = matches[i]?.data as RecipeMatchResponse | undefined;
    return { recipe, match: m && kitchen ? kitchenMatch(m, kitchen) : null };
  });
  const existingNames = React.useMemo(
    () => new Set(serverRecipes.map((r) => r.name.trim().toLowerCase())),
    [serverRecipes],
  );
  const catalogueEntries = React.useMemo(() => {
    const items = (pantryItems.data?.items ?? []) as ReachableItem[];
    return CATALOGUE_RECIPES.filter((r) => !existingNames.has(r.name.trim().toLowerCase())).map((recipe) => ({
      recipe,
      match: matchCatalogueRecipe(recipe, items, kitchen),
    }));
  }, [existingNames, kitchen, pantryItems.data]);
  const entries = React.useMemo(() => [...serverEntries, ...catalogueEntries], [serverEntries, catalogueEntries]);
  return { entries, loading: false, error: null };
}

/** Save tweaks: PATCH the recipe's lines (its owner only). */
export function useSaveTweaks() {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (recipeId: string, body: UpdateRecipeRequest): Promise<ApiResult<unknown>> => {
      const r = await wrap(() => client.kitchen.updateRecipe(recipeId, body, { idempotencyKey: crypto.randomUUID() }));
      if (r.ok) {
        qc.setQueryData(qk.kitchenRecipe(recipeId), r.data);
        void qc.invalidateQueries({ queryKey: qk.kitchenRecipeBook() });
        void qc.invalidateQueries({ queryKey: qk.kitchenRecipeMatches(recipeId) });
      }
      return r;
    },
    [client, qc],
  );
}

/** Cooked!: POST the dish (taking its ingredients out of the kitchen), then every pantry and dish read again. */
export function useCookFromRecipe() {
  const { client } = useSession();
  const qc = useQueryClient();
  const key = React.useRef<string | null>(null);
  return React.useCallback(
    async (request: Parameters<typeof client.kitchen.cookDish>[0]): Promise<ApiResult<KitchenDish>> => {
      key.current ??= crypto.randomUUID();
      const r = await wrap(async () => (await client.kitchen.cookDish(request, { idempotencyKey: key.current! })).dish);
      if (r.ok) {
        key.current = null;
        refreshAfterDish(qc, r.data);
        void qc.invalidateQueries({ queryKey: qk.kitchenRecipeBook() });
      } else if (r.status > 0 && r.status < 500) {
        key.current = null;
      }
      return r;
    },
    [client, qc],
  );
}

// ── Timers (the worker's `/v1/kitchen/me/timers`) ─────────────────

const TIMERS_KEY = ["kitchenTimers"] as const;

/** A timer on this page: running ones live on the server; a paused one only here, with what was left. */
export interface CookTimer {
  id: string;
  label: string;
  /** Running: when it ends. */
  endsAt: string | null;
  /** Paused: seconds left. */
  pausedSec: number | null;
  /** The server timer while running. */
  serverId: string | null;
}

/**
 * The page's timers: Start sets a server timer (so the push still finds a
 * locked phone); Pause cancels it and keeps what is left here; Start again
 * sets a new one; delete cancels it. The worker has no pause, hence this.
 */
export function useCookTimers() {
  const { client } = useSession();
  const qc = useQueryClient();
  const server = useApiQuery<KitchenTimer[]>(TIMERS_KEY, () => wrap(async () => (await client.kitchen.timers()).timers));
  const [paused, setPaused] = React.useState<CookTimer[]>([]);
  const [gone, setGone] = React.useState<ReadonlySet<string>>(new Set());
  const timers: CookTimer[] = [
    ...(server.data ?? [])
      .filter((t) => !gone.has(t.id))
      .map((t) => ({ id: t.id, label: t.label, endsAt: t.endsAt, pausedSec: null, serverId: t.id })),
    ...paused,
  ];
  const refresh = React.useCallback(() => void qc.invalidateQueries({ queryKey: TIMERS_KEY }), [qc]);

  const start = React.useCallback(
    async (label: string, seconds: number): Promise<boolean> => {
      const endsAt = new Date(Date.now() + Math.max(30, seconds) * 1000).toISOString();
      const r = await wrap(() => client.kitchen.createTimer({ label: label.slice(0, 60), endsAt, url: "/cook" }, { idempotencyKey: crypto.randomUUID() }));
      refresh();
      return r.ok;
    },
    [client, refresh],
  );
  const cancel = React.useCallback(
    (serverId: string) => {
      setGone((g) => new Set(g).add(serverId));
      void wrap(() => client.kitchen.cancelTimer(serverId)).then(refresh);
    },
    [client, refresh],
  );
  const pause = React.useCallback(
    (t: CookTimer, secLeft: number) => {
      if (t.serverId) cancel(t.serverId);
      setPaused((p) => [{ id: `paused_${t.id}`, label: t.label, endsAt: null, pausedSec: secLeft, serverId: null }, ...p]);
    },
    [cancel],
  );
  const resume = React.useCallback(
    async (t: CookTimer) => {
      setPaused((p) => p.filter((x) => x.id !== t.id));
      await start(t.label, t.pausedSec ?? 60);
    },
    [start],
  );
  const remove = React.useCallback(
    (t: CookTimer) => {
      if (t.serverId) cancel(t.serverId);
      else setPaused((p) => p.filter((x) => x.id !== t.id));
    },
    [cancel],
  );
  return { timers, start, pause, resume, remove, cancel };
}
