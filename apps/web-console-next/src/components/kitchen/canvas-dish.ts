import type { KitchenDish } from "@saas/contracts/kitchen";
import { formatMinor } from "@saas/kitchen-engine/money";
import { servingAmount, servingOf, servingText, servingWordFor, type SplitView, type WhoRow } from "./dish";

/**
 * The posted dish's page as the Main board draws it (cookpool-canvas CV-8):
 * the words and numbers of its header, the portions-left bar by person, How
 * much did you have, the rows with their cost, Leftovers and the one button.
 * The screen is `canvas-dish-ui.tsx`; the split itself stays `dish.ts`'s.
 */

/** The bar's colours, one per person in turn (tokens only). */
export const DISH_SEG_COLORS: readonly string[] = [
  "hsl(var(--primary))",
  "hsl(var(--cp-owed))",
  "hsl(var(--cp-tomato))",
  "hsl(var(--cp-slate))",
  "hsl(var(--cp-purple))",
  "hsl(var(--cp-soon))",
];

/** The pill at the top right: FINALIZED, COOKED BY MEERA, OPEN · PEOPLE CLAIM, SPLIT. */
export function dishStatus(dish: Pick<KitchenDish, "state" | "splitMode">, isCook: boolean, cookName: string): { label: string; done: boolean } {
  if (dish.state === "finalized") return { label: "FINALIZED", done: true };
  if (dish.state === "canceled") return { label: "CANCELED", done: true };
  if (!isCook) return { label: `COOKED BY ${cookName.toUpperCase()}`, done: false };
  if (dish.state === "draft") return { label: "DRAFT", done: false };
  return { label: dish.splitMode === "claims" ? "OPEN · PEOPLE CLAIM" : "SPLIT", done: false };
}

/** What `half` half-steps of the dish cost, to the paisa (rounded; the engine charges). */
export function costOf(dish: Pick<KitchenDish, "totalMinor" | "portionsHalf" | "currency">, half: number): string {
  return formatMinor(Math.round((dish.totalMinor * half) / Math.max(1, dish.portionsHalf)), dish.currency);
}

/** "₹9.00 a bowl", "₹6.00 per 100 g": one of the dish's measure. */
export function eachOf(dish: Pick<KitchenDish, "totalMinor" | "portionsHalf" | "currency" | "servingWord" | "servingPerHalfMilli">): string {
  const s = servingOf(dish);
  if (s.word === "g") return `${costOf(dish, 100_000 / s.perHalfMilli)} per 100 g`;
  return `${costOf(dish, 1000 / s.perHalfMilli)} a ${servingWordFor(1000 / s.perHalfMilli, s)}`;
}

/** The header's second line: "Flat 4B · ₹108.00 · ₹9.00 a bowl". */
export function dishHeadLine(dish: KitchenDish, groupName: string | null): string {
  return [groupName, formatMinor(dish.totalMinor, dish.currency), eachOf(dish)].filter(Boolean).join(" · ");
}

export interface DishSeg {
  key: string;
  width: string;
  color: string;
}

export interface DishBar {
  /** "7 bowls of 12 bowls left", or "All settled" once it is final. */
  left: string;
  /** "2 people". */
  of: string;
  segs: DishSeg[];
}

/** Who had some, in the order of the rows: everyone with a portion (or a fixed amount). */
export function hadRows(rows: readonly WhoRow[]): WhoRow[] {
  return rows.filter((r) => r.half > 0 || r.exactMinor !== null);
}

/** The portions-left bar by person: a segment each, as wide as their share of the dish. */
export function dishBar(dish: KitchenDish, split: Pick<SplitView, "unclaimedHalf">, rows: readonly WhoRow[]): DishBar {
  const s = servingOf(dish);
  const had = hadRows(rows).filter((r) => r.half > 0);
  const n = had.length;
  return {
    left: dish.state === "finalized" ? "All settled" : `${servingText(split.unclaimedHalf, s)} of ${servingText(dish.portionsHalf, s)} left`,
    of: `${n} ${n === 1 ? "person" : "people"}`,
    segs: had.map((r, i) => ({
      key: r.subjectId,
      width: `${Math.min(100, (r.half * 100) / Math.max(1, dish.portionsHalf))}%`,
      color: DISH_SEG_COLORS[i % DISH_SEG_COLORS.length]!,
    })),
  };
}

/** How much did you have: "1½" and "bowls", and what it costs. */
export function myHad(dish: KitchenDish, half: number): { value: string; unit: string; cost: string } {
  const s = servingOf(dish);
  return { value: servingAmount(half, s), unit: servingWordFor(half, s), cost: costOf(dish, half) };
}

/** A row's amount: "owes you ₹18.00" to the cook once it is final, else what it costs. */
export function rowAmount(dish: KitchenDish, row: WhoRow, isCook: boolean): { text: string; owed: boolean } {
  const minor = row.exactMinor ?? row.amountMinor ?? Math.round((dish.totalMinor * row.half) / Math.max(1, dish.portionsHalf));
  const amount = formatMinor(minor, dish.currency);
  if (isCook && !row.isMe && dish.state === "finalized") return { text: `owes you ${amount}`, owed: true };
  return { text: amount, owed: false };
}

/** The Leftovers row: "5 bowls", "still up for grabs" or "kept by you", and their worth. */
export function leftoversRow(dish: KitchenDish, split: Pick<SplitView, "unclaimedHalf" | "unclaimedMinor" | "over">, isCook: boolean, cookName: string): { portions: string; who: string; amount: string } | null {
  if (split.over || split.unclaimedHalf <= 0 || dish.state === "canceled") return null;
  return {
    portions: servingText(split.unclaimedHalf, servingOf(dish)),
    who: dish.state === "finalized" ? `kept by ${isCook ? "you" : cookName}` : "still up for grabs",
    amount: formatMinor(split.unclaimedMinor, dish.currency),
  };
}

/** The one button's words: the cook's Finalize, or a member's Done with what they had. */
export function finalizeLabel(dish: KitchenDish, isCook: boolean, myHalf: number): string {
  if (isCook) return dish.state === "finalized" ? "Finalized · in Money" : `Finalize · split ${formatMinor(dish.totalMinor, dish.currency)} by what each had`;
  if (dish.state === "finalized") return "Settle up";
  return myHalf > 0 ? `Done · ${servingText(myHalf, servingOf(dish))} · ${costOf(dish, myHalf)}` : "Done";
}

/** The toast as posting lands on the dish (the board): "Kheer posted to Flat 4B · recipe saved", "Kheer cooked". */
export function postedText(input: { name: string; groupName: string | null; shared: boolean; recipeSaved: boolean }): string {
  return `${input.name}${input.shared ? ` posted to ${input.groupName ?? "the group"}` : " cooked"}${input.recipeSaved ? " · recipe saved" : ""}`;
}
