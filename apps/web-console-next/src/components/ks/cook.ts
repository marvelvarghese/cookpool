import {
  MAX_DISH_INGREDIENTS,
  RECIPE_MAX_FACTOR_MILLI,
  RECIPE_MIN_FACTOR_MILLI,
  type CookDishRequest,
  type CookIngredientRequest,
  type KitchenDimension,
  type KitchenRecipe,
  type KitchenRecipeStep,
  type RecipeLineMatch,
  type RecipeMatchItem,
  type RecipeSummary,
} from "@saas/contracts/kitchen";

/**
 * The Cook tab's pure rules (cookpool-shared-kitchen KS-6, parity-inventory.md
 * §2.2, §2.3, §4): a recipe's match against the active kitchen, the list's
 * filters and order, the cook page's draft (scale by the main ingredient,
 * untick and edit lines), its estimated cost from pantry prices, the dish it
 * cooks, and the step timers' words.
 */

/** The personal pantry's kitchen key (`pantryKey`); any other key is a group's `org_…`. */
export const PERSONAL_KITCHEN = "personal";

// ── Match (prototype `getRecipeMatch`) ────────────────────────────

export interface KitchenMatch {
  lines: number;
  have: number;
  missingCount: number;
  matchPct: number;
}

/** Whether a match item sits in the kitchen (`personal`, or a group's `org_…`). */
export function inKitchen(item: Pick<RecipeMatchItem, "orgId">, kitchen: string): boolean {
  return kitchen === PERSONAL_KITCHEN ? item.orgId === null : item.orgId === kitchen;
}

/** A line is had when it is "always" (to taste, Always have) or an item of the kitchen has some left. */
export function lineHad(line: Pick<RecipeLineMatch, "status" | "items">, kitchen: string): boolean {
  if (line.status === "always") return true;
  return line.items.some((i) => inKitchen(i, kitchen) && i.qtyLeftMilli > 0);
}

/** The server's match (every pantry) narrowed to one kitchen: missing count and match %. */
export function kitchenMatch(match: { lines: readonly Pick<RecipeLineMatch, "status" | "items">[] }, kitchen: string): KitchenMatch {
  const lines = match.lines.length;
  const have = match.lines.filter((l) => lineHad(l, kitchen)).length;
  return { lines, have, missingCount: lines - have, matchPct: Math.round((have / Math.max(1, lines)) * 100) };
}

// ── The list ──────────────────────────────────────────────────────

export type CookFilter = "all" | "ready" | "quick";

export const COOK_FILTERS: readonly { id: CookFilter; label: string }[] = [
  { id: "all", label: "All recipes" },
  { id: "ready", label: "Ready now (0 missing)" },
  { id: "quick", label: "Under 20m" },
];

export const QUICK_MINUTES = 20;

export interface CookEntry {
  recipe: Pick<RecipeSummary, "id" | "name" | "minutes">;
  /** Null until its match is read. */
  match: KitchenMatch | null;
}

/** Search by name, the chip's filter, then fewest missing first (unread matches last; ties keep their order). */
export function rankRecipes<T extends CookEntry>(entries: readonly T[], filter: CookFilter, search: string): T[] {
  const q = search.trim().toLowerCase();
  const missing = (e: CookEntry) => (e.match ? e.match.missingCount : Number.POSITIVE_INFINITY);
  return entries
    .filter((e) => {
      if (q && !e.recipe.name.toLowerCase().includes(q)) return false;
      if (filter === "ready") return e.match?.missingCount === 0;
      if (filter === "quick") return e.recipe.minutes !== null && e.recipe.minutes <= QUICK_MINUTES;
      return true;
    })
    .map((e, i) => ({ e, i }))
    .sort((a, b) => missing(a.e) - missing(b.e) || a.i - b.i)
    .map((x) => x.e);
}

/** Yours and your saved copies, then your groups' — each recipe once. */
export function mergeRecipes<T extends { id: string }>(...lists: readonly (readonly T[] | null | undefined)[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const list of lists) for (const r of list ?? []) if (!seen.has(r.id)) (seen.add(r.id), out.push(r));
  return out;
}

/** The card's badge: "✓ 0 missing · Cook now" or "{n} missing". */
export function missingBadge(missingCount: number): string {
  return missingCount === 0 ? "✓ 0 missing · Cook now" : `${missingCount} missing`;
}

/** The card's eyebrow source: Cookpool's own, a saved copy, yours, or its owner. */
export function sourceWord(recipe: Pick<RecipeSummary, "isSystem" | "mine" | "source" | "ownerName">): string {
  if (recipe.isSystem) return "Cookpool";
  if (recipe.mine) return recipe.source ? "Saved" : "My recipe";
  return recipe.ownerName ?? "Kitchen";
}

// ── The draft (prototype `cookDraft`) ─────────────────────────────

export interface DraftLine {
  position: number;
  name: string;
  unit: string | null;
  /** The recipe's own amount in `unit`; null to taste. */
  baseQty: number | null;
  /** Thousandths of the base unit per one `unit` (qtyMilli / quantity). */
  milliPerUnit: number;
  qty: number | null;
  isMain: boolean;
  checked: boolean;
}

export interface CookDraft {
  baseMainQty: number;
  mainQty: number;
  lines: DraftLine[];
  /** Struck-through steps by index. */
  steps: Record<number, boolean>;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function draftFromRecipe(recipe: Pick<KitchenRecipe, "lines">): CookDraft {
  const lines: DraftLine[] = recipe.lines.map((l) => {
    const qty = l.toTaste || l.quantity === null ? null : l.quantity;
    return {
      position: l.position,
      name: l.name,
      unit: l.toTaste ? null : l.unit,
      baseQty: qty,
      milliPerUnit: qty && l.qtyMilli !== null ? l.qtyMilli / qty : 1000,
      qty,
      isMain: l.isMain,
      checked: true,
    };
  });
  const main = mainOf(lines);
  const base = main?.baseQty ?? 1;
  return { baseMainQty: base, mainQty: base, lines, steps: {} };
}

/** The main line (the first with an amount when none says so). */
export function mainOf(lines: readonly DraftLine[]): DraftLine | null {
  return lines.find((l) => l.isMain && l.qty !== null) ?? lines.find((l) => l.qty !== null) ?? null;
}

/** How far the draft is scaled: main ÷ its base. */
export function draftRatio(d: Pick<CookDraft, "mainQty" | "baseMainQty">): number {
  return d.mainQty / Math.max(Number.EPSILON, d.baseMainQty);
}

/** The ratio as the server's factor (thousandths, within its bounds). */
export function draftFactorMilli(d: Pick<CookDraft, "mainQty" | "baseMainQty">): number {
  return Math.min(RECIPE_MAX_FACTOR_MILLI, Math.max(RECIPE_MIN_FACTOR_MILLI, Math.round(draftRatio(d) * 1000)));
}

/**
 * Scale by the main ingredient (prototype `scaleByMainIngredient`): main =
 * max(1, input); every other amount = its base × ratio, to one decimal. The
 * prototype floored them at 1, which turned ½ tsp into 1 at 1x; here the
 * floor is 0.1 (departure). To-taste lines never scale.
 */
export function scaleDraft(d: CookDraft, input: number): CookDraft {
  const q = Math.max(1, Number.isFinite(input) ? input : 1);
  const main = mainOf(d.lines);
  const ratio = q / Math.max(Number.EPSILON, d.baseMainQty);
  return {
    ...d,
    mainQty: q,
    lines: d.lines.map((l) => {
      if (l.baseQty === null) return l;
      if (main && l.position === main.position) return { ...l, qty: q };
      return { ...l, qty: Math.max(0.1, round1(l.baseQty * ratio)) };
    }),
  };
}

/** Edit one line's amount (prototype `updateCookIngredientQty`): the main one rescales everything. */
export function setLineQty(d: CookDraft, position: number, value: number): CookDraft {
  const v = Math.max(0, Number.isFinite(value) ? value : 0);
  const main = mainOf(d.lines);
  if (main && main.position === position) return scaleDraft(d, v || 1);
  return { ...d, lines: d.lines.map((l) => (l.position === position && l.qty !== null ? { ...l, qty: v } : l)) };
}

export function toggleLine(d: CookDraft, position: number): CookDraft {
  return { ...d, lines: d.lines.map((l) => (l.position === position ? { ...l, checked: !l.checked } : l)) };
}

export function toggleStep(d: CookDraft, index: number): CookDraft {
  return { ...d, steps: { ...d.steps, [index]: !d.steps[index] } };
}

/** − and + on the main amount: ×0.75 and ×1.25, rounded (and at least one whole step, so small amounts still move). */
export function minusTarget(qty: number): number {
  return Math.max(1, Math.min(qty - 1, Math.round(qty * 0.75)));
}
export function plusTarget(qty: number): number {
  return Math.max(qty + 1, Math.round(qty * 1.25));
}

export const PRESETS = [0.5, 1, 1.5, 2] as const;

export function presetTarget(d: Pick<CookDraft, "baseMainQty">, mult: number): number {
  return Math.max(1, Math.round(d.baseMainQty * mult));
}

export function presetActive(d: Pick<CookDraft, "mainQty" | "baseMainQty">, mult: number): boolean {
  return Math.abs(draftRatio(d) - mult) < 0.05;
}

export function checkedCount(d: Pick<CookDraft, "lines">): number {
  return d.lines.filter((l) => l.checked).length;
}

/** The draft's amounts as the recipe edit writes them (Save tweaks). */
export function draftLinesInput(recipe: Pick<KitchenRecipe, "lines">, d: CookDraft) {
  return recipe.lines.map((l) => {
    const dl = d.lines.find((x) => x.position === l.position);
    const qty = dl?.qty ?? l.quantity;
    return l.toTaste || qty === null
      ? { foodKey: l.foodKey, name: l.name, toTaste: true, isMain: false }
      : { foodKey: l.foodKey, name: l.name, quantity: qty, unit: l.unit, isMain: l.isMain };
  });
}

/** Servings at the draft's size: max(1, round(serves × ratio)). */
export function draftServings(serves: number, d: Pick<CookDraft, "mainQty" | "baseMainQty">): number {
  return Math.max(1, Math.round(serves * draftRatio(d)));
}

// ── Cost (price / total × qty) ────────────────────────────────────

export interface PricedItem {
  priceMinor: number;
  qtyBoughtMilli: number;
}

/**
 * Item base units per line base unit, from the server's take: what the
 * items give ÷ what of the line they cover. 1 when nothing is taken.
 */
function conversion(line: Pick<RecipeLineMatch, "items" | "needMilli" | "availableMilli">): number {
  const take = line.items.reduce((s, i) => s + i.takeMilli, 0);
  const covered = Math.min(line.needMilli ?? 0, line.availableMilli);
  return take > 0 && covered > 0 ? take / covered : 1;
}

/**
 * One line's cost at `qtyMilli` (line base), in minor units: the average
 * price per base unit (price ÷ total bought) of the kitchen's items the
 * line takes from — any pantry's when the kitchen has none priced — times
 * the amount. Null when no item prices it (the prototype's recipe estimate
 * has no counterpart in a recipe).
 */
export function lineCostMinor(
  line: Pick<RecipeLineMatch, "items" | "needMilli" | "availableMilli">,
  kitchen: string,
  prices: ReadonlyMap<string, PricedItem>,
  qtyMilli: number,
): number | null {
  const priced = (items: readonly RecipeMatchItem[]) =>
    items.filter((i) => {
      const p = prices.get(i.itemId);
      return !!p && p.qtyBoughtMilli > 0 && i.takeMilli > 0;
    });
  let use = priced(line.items.filter((i) => inKitchen(i, kitchen)));
  if (!use.length) use = priced(line.items);
  if (!use.length) return null;
  let money = 0;
  let take = 0;
  for (const i of use) {
    const p = prices.get(i.itemId)!;
    money += (i.takeMilli * p.priceMinor) / p.qtyBoughtMilli;
    take += i.takeMilli;
  }
  return (money / take) * conversion(line) * qtyMilli;
}

/** The draft's estimated cost in minor units: Σ over ticked lines with an amount. */
export function estCostMinor(
  d: Pick<CookDraft, "lines">,
  matchLines: readonly RecipeLineMatch[] | null | undefined,
  kitchen: string,
  prices: ReadonlyMap<string, PricedItem>,
): number {
  if (!matchLines) return 0;
  let total = 0;
  for (const l of d.lines) {
    if (!l.checked || !l.qty) continue;
    const m = matchLines.find((x) => x.position === l.position);
    if (!m) continue;
    total += lineCostMinor(m, kitchen, prices, l.qty * l.milliPerUnit) ?? 0;
  }
  return Math.round(total);
}

// ── Cooked! (the dish) ────────────────────────────────────────────

export const BASE_UNITS: Readonly<Record<KitchenDimension, string>> = { count: "pcs", mass: "g", volume: "ml", pack: "pack" };

export interface StockItem {
  qtyLeftMilli: number;
  dimension: KitchenDimension;
}

/**
 * The dish (POST /v1/kitchen/me/dishes): shared with the kitchen's group
 * (none for the personal kitchen) in assign mode — a draft the cook splits
 * later (KS-7's Finalize) — at the draft's servings and factor. Each ticked
 * line takes its amount from the kitchen's items in the server's order
 * (soonest use-by first), each at most what is left; a line the kitchen
 * lacks takes nothing (the prototype's rule).
 */
export function cookDishRequest(input: {
  name: string;
  recipeId: string;
  kitchen: string;
  serves: number;
  draft: CookDraft;
  matchLines: readonly RecipeLineMatch[];
  stock: ReadonlyMap<string, StockItem>;
}): CookDishRequest {
  const { draft, kitchen } = input;
  const ingredients: CookIngredientRequest[] = [];
  for (const l of draft.lines) {
    if (!l.checked || !l.qty) continue;
    const m = input.matchLines.find((x) => x.position === l.position);
    if (!m) continue;
    let want = Math.round(l.qty * l.milliPerUnit * conversion(m));
    for (const i of m.items) {
      if (want <= 0) break;
      if (!inKitchen(i, kitchen)) continue;
      const s = input.stock.get(i.itemId);
      const left = s?.qtyLeftMilli ?? i.qtyLeftMilli;
      const take = Math.min(want, left);
      if (take <= 0 || !s) continue;
      ingredients.push({ itemId: i.itemId, quantity: take / 1000, unit: BASE_UNITS[s.dimension], recipeLine: l.position });
      want -= take;
    }
  }
  return {
    name: input.name,
    orgId: kitchen === PERSONAL_KITCHEN ? null : kitchen,
    portionsHalf: draftServings(input.serves, draft) * 2,
    splitMode: "assign",
    ingredients: ingredients.slice(0, MAX_DISH_INGREDIENTS),
    recipeId: input.recipeId,
    recipeFactorMilli: draftFactorMilli(draft),
  };
}

// ── Timers ────────────────────────────────────────────────────────

/** mm:ss (prototype `formatSec`). */
export function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** A step's timer in whole minutes (its longest time), or null for an untimed step. */
export function stepTimerMinutes(step: Pick<KitchenRecipeStep, "minSeconds" | "maxSeconds"> | null | undefined): number | null {
  const sec = step?.maxSeconds ?? step?.minSeconds ?? null;
  return sec && sec > 0 ? Math.max(1, Math.round(sec / 60)) : null;
}

/** "{first word of the title} Step {n}". */
export function stepTimerLabel(title: string, index: number): string {
  return `${title.trim().split(/\s+/)[0] ?? ""} Step ${index + 1}`.trim();
}

/** Seconds left on a timer at `now` (ms). */
export function secondsLeft(endsAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000));
}
