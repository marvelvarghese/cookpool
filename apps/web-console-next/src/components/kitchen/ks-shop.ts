/**
 * The Shop tab (cookpool-shared-kitchen KS-8, prototype `renderShopView`) as pure view-models:
 * the active kitchen's shopping list as checkbox rows (name, reason, last paid price), the
 * Restock & Share summary, and which pantry the tab shows. Ticks are the list's device ticks
 * (`GOT_KEY`), so the run reads the same. Dependency-free, so it is unit-testable.
 */

import type { StaplePantry, StaplesResponse } from "@saas/contracts/kitchen";
import { shoppingLines } from "@saas/contracts/kitchen";
import { ALL_VIEW, pantryName, stapleKey } from "./kitchen-staples";
import { memberLabel, type MemberNames } from "./members";
import { gotKey } from "./shopping-list";

export interface ShopRow {
  /** `gotKey`. */
  key: string;
  name: string;
  reason: string;
  /** Last paid price in minor units; null when never bought. */
  lastPriceMinor: number | null;
  checked: boolean;
}

export interface ShopView {
  pantry: StaplePantry | null;
  kitchen: string;
  rows: ShopRow[];
  checkedCount: number;
  /** Sum of the ticked rows' last prices, in rupees. */
  checkedTotal: number;
}

/** The kitchen the tab shows: the kept choice when it is one of yours, else your first group, else Mine. */
export function activeShopPantry(res: StaplesResponse | null | undefined, view: string): StaplePantry | null {
  const pantries = res?.pantries ?? [];
  if (view !== ALL_VIEW) {
    const kept = pantries.find((p) => stapleKey(p.owner) === view);
    if (kept) return kept;
  }
  return pantries.find((p) => p.owner.kind === "group") ?? pantries[0] ?? null;
}

/** "Running low" for a Low staple, "Out of stock" for an Out one, a KS-4 line's own reason, else "Added by You". */
export function shopReason(line: { source: "staple"; status: string } | { source: "item"; addedBy: string; reason?: string | null }, meId: string | null, names?: MemberNames | null): string {
  if (line.source === "staple") return line.status === "out" ? "Out of stock" : "Running low";
  if (line.reason?.trim()) return line.reason.trim();
  return `Added by ${line.addedBy === meId ? "You" : memberLabel(line.addedBy, meId, names)}`;
}

export function shopView(res: StaplesResponse | null | undefined, ctx: { view: string; got: readonly string[]; meId: string | null; names?: MemberNames | null }): ShopView {
  const pantry = activeShopPantry(res, ctx.view);
  const got = new Set(ctx.got);
  const rows: ShopRow[] = [];
  if (pantry) {
    const pk = stapleKey(pantry.owner);
    for (const l of shoppingLines(pantry)) {
      const name = l.source === "staple" ? l.staple.name : l.item.name;
      const key = gotKey(pk, l.source, name);
      rows.push({
        key,
        name,
        reason: l.source === "staple" ? shopReason({ source: "staple", status: l.staple.status }, ctx.meId, ctx.names) : shopReason({ source: "item", addedBy: l.item.addedBy, reason: l.item.reason ?? null }, ctx.meId, ctx.names),
        lastPriceMinor: l.source === "staple" ? l.staple.lastPriceMinor : (l.item.lastPriceMinor ?? null),
        checked: got.has(key),
      });
    }
  }
  const checked = rows.filter((r) => r.checked);
  return {
    pantry,
    kitchen: pantry ? pantryName(pantry.owner) : "your kitchen",
    rows,
    checkedCount: checked.length,
    checkedTotal: checked.reduce((s, r) => s + (r.lastPriceMinor ?? 0), 0) / 100,
  };
}

/** The staples read cut to one pantry (the run's rows come from it). */
export function onlyPantry(res: StaplesResponse, pantry: StaplePantry): StaplesResponse {
  const pk = stapleKey(pantry.owner);
  return { pantries: res.pantries.filter((p) => stapleKey(p.owner) === pk) };
}

export const stockedToast = (n: number, kitchen: string) => `Stocked ${n} ${n === 1 ? "item" : "items"} into ${kitchen}`;
