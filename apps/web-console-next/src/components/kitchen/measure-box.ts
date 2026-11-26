/**
 * Pure view-models for Cookpool's expanded box-button measurement selector
 * and inline custom measure creator — shared by Add item (`/pantry/new`),
 * the Bought shopping run (`ListRun`), and Kitchen's `AmountSheet`.
 *
 * Every custom measure maps to the item's own dimension (never across
 * dimensions): `mass` → g / kg, `volume` → ml / L, `count` → pcs,
 * `pack` → count of pieces/slices inside 1 pack. Dependency-free so every
 * rule is unit-testable.
 */

import type { KitchenDimension, KitchenMeasure, KitchenMeasureInput } from "@saas/contracts/kitchen";
import type { UnitKey } from "@saas/kitchen-engine/units";
import { MAX_MEASURES, measureRow, wordProblem, wordsFor } from "./measures";

/** Friendly subtitle shown inside standard unit box buttons. */
export const UNIT_SUBTITLES: Readonly<Record<UnitKey, string>> = {
  pcs: "pieces",
  dozen: "12 pcs",
  g: "grams",
  kg: "kilograms",
  ml: "millilitres",
  L: "litres",
  pack: "packs",
  tsp: "5 ml",
  tbsp: "15 ml",
  cup: "240 ml",
};

/** What base units the inline custom measure creator offers for a dimension. */
export interface CustomMeasureBase {
  unit: string;
  /** Factor to convert 1 of `unit` into the dimension's base unit (g, ml, pcs). */
  factor: number;
}

export function customMeasureBases(dimension: KitchenDimension): readonly CustomMeasureBase[] {
  switch (dimension) {
    case "mass":
      return [
        { unit: "g", factor: 1 },
        { unit: "kg", factor: 1000 },
      ];
    case "volume":
      return [
        { unit: "ml", factor: 1 },
        { unit: "L", factor: 1000 },
      ];
    case "pack":
      return [{ unit: "pack", factor: 1 }];
    default:
      return [{ unit: "pcs", factor: 1 }];
  }
}

/** Placeholder examples in the inline custom measure form, tailored per dimension. */
export function customMeasureExample(dimension: KitchenDimension): { word: string; size: string } {
  switch (dimension) {
    case "mass":
      return { word: "katori", size: "150" };
    case "volume":
      return { word: "glass", size: "250" };
    case "pack":
      return { word: "slice", size: "16" };
    default:
      return { word: "tray", size: "12" };
  }
}

export type CustomMeasureRead =
  | { ok: true; input: KitchenMeasureInput; id: string }
  | { ok: false; problem: string | null };

/**
 * Parse a custom measure from the inline creator into `KitchenMeasureInput`:
 * - `mass`: "1 [katori] = [150] g" or "1 [bag] = [2] kg"
 * - `volume`: "1 [glass] = [250] ml" or "1 [bottle] = [1.5] L"
 * - `count`: "1 [tray] = [12] pcs"
 * - `pack`: "[16] [slices] in 1 pack" (whole number >= 1)
 */
export function readCustomMeasure(
  dimension: KitchenDimension,
  word: string,
  size: string,
  existing: readonly Pick<KitchenMeasure, "one" | "many">[],
  sizeUnit?: string,
): CustomMeasureRead {
  const one = word.trim();
  const sizeTrimmed = size.trim().replace(",", ".");
  if (!one && !sizeTrimmed) return { ok: false, problem: null };
  if (existing.length >= MAX_MEASURES) return { ok: false, problem: `${MAX_MEASURES} measures at most` };
  if (!one) return { ok: false, problem: "Name the measure" };
  const clash = wordProblem(one, existing);
  if (clash) return { ok: false, problem: clash };

  const n = Number(sizeTrimmed);
  if (!Number.isFinite(n) || n <= 0) {
    return { ok: false, problem: dimension === "pack" ? "Say how many in 1 pack" : "Say how much one is" };
  }

  const words = wordsFor(one);
  const id = `m:${words.one.toLowerCase()}`;

  if (dimension === "pack") {
    if (!Number.isInteger(n) || n < 1 || n > 10_000) {
      return { ok: false, problem: "Enter a whole number like 16" };
    }
    return { ok: true, input: { one: words.one, many: words.many, count: n, amountMilli: 1_000 }, id };
  }

  const bases = customMeasureBases(dimension);
  const base = bases.find((b) => b.unit === sizeUnit) ?? bases[0]!;
  const amountMilli = Math.round(n * base.factor * 1_000);
  if (!Number.isSafeInteger(amountMilli) || amountMilli < 1) {
    return { ok: false, problem: "Enter a valid amount" };
  }
  return {
    ok: true,
    input: { one: words.one, many: words.many, count: 1, amountMilli },
    id,
  };
}

/**
 * Human-readable equivalence for a measure inside a box button:
 * - mass/volume: "1 katori ≈ 150 g"
 * - count: "1 tray = 12 pcs"
 * - pack: "16 slices in a pack"
 */
export function measureEquivalence(
  m: Pick<KitchenMeasure, "one" | "many" | "count" | "amountMilli">,
  dimension: KitchenDimension,
): string {
  const row = measureRow({ id: "", ...m }, dimension);
  if (dimension === "pack") {
    return `${m.count} ${m.count === 1 ? m.one : m.many} ${row.size.replace(/^\d+\s+/, "")}`;
  }
  return `${row.name} ${row.size.startsWith("≈") ? row.size : `= ${row.size}`}`;
}

/** Compact equivalence subtitle for inside a box card: "≈ 150 g", "12 pcs", "16 / pack". */
export function measureShortSize(
  m: Pick<KitchenMeasure, "one" | "many" | "count" | "amountMilli">,
  dimension: KitchenDimension,
): string {
  const row = measureRow({ id: "", ...m }, dimension);
  if (dimension === "pack") return `${m.count} / pack`;
  return row.size;
}
