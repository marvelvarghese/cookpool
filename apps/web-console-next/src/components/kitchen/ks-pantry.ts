/**
 * The Shared Kitchen's Pantry tab (cookpool-shared-kitchen KS-3), as pure
 * rules: the prototype's `renderPantryView`, `setupPantrySwipeToUse` and
 * `renderUseItemModal` (parity-inventory §2.1, §3.1–3.3, §4) over the real
 * `KitchenItem`. No React here, so every rule is unit-tested.
 *
 * KS-4 adds `tag` and `kitchenCategory` to items; until an item carries them
 * the category is read from its name and category here (the same words as
 * KS-4's `kitchenCategoryOf`) and the tag is hidden.
 */
import type { KitchenItem, Pantry } from "@saas/contracts/kitchen";

export const KS_PANTRY_CHIPS = ["All", "Low", "Produce", "Dairy & Eggs", "Grains", "Proteins", "Pantry"] as const;
export type KsPantryChip = (typeof KS_PANTRY_CHIPS)[number];

/** Below this share of what was bought left, a row shows the low dot and a rose bar (prototype: pct < 25). */
export const KS_LOW_PERCENT = 25;

/** The search params the Scan and Add buttons open (KS-5 mounts its sheets on them). */
export const KS_PANTRY_SHEET_PARAM = "sheet";
export type KsPantrySheet = "scan" | "add";
export function parseKsPantrySheet(raw: string | null | undefined): KsPantrySheet | null {
  return raw === "scan" || raw === "add" ? raw : null;
}

/** The Use sheet's measurements to the item's base unit (prototype UNIT_CONVERSIONS). */
export const KS_UNIT_CONVERSIONS: Record<string, Record<string, number>> = {
  ml: { ml: 1, L: 1000, tbsp: 15, tsp: 5, cup: 240 },
  g: { g: 1, kg: 1000, tbsp: 15, tsp: 5, cup: 150 },
  pcs: { pcs: 1 },
  pack: { pack: 1 },
};

/** Fields KS-4 adds to an item; read loosely so the tab works before and after it lands. */
type MaybeKs4 = Pick<KitchenItem, "tag" | "kitchenCategory">;

const CATEGORY_WORDS: ReadonlyArray<[string, readonly string[]]> = [
  ["Cooked", ["leftover", "cooked"]],
  ["Dairy & Eggs", ["dairy", "egg"]],
  ["Produce", ["produce", "vegetable", "veg", "fruit", "herb", "greens"]],
  ["Grains", ["grain", "cereal", "bakery", "bread", "flour"]],
  ["Proteins", ["protein", "meat", "fish", "seafood", "poultry"]],
  ["Pantry", ["pantry", "spice", "condiment", "oil", "sauce", "staple", "beverage", "snack"]],
];
const NAME_WORDS: ReadonlyArray<[string, readonly string[]]> = [
  ["Produce", ["eggplant", "brinjal"]],
  ["Pantry", ["almond butter", "peanut butter", "oil", "honey", "soy", "sauce", "coffee", "espresso", "tea", "salt", "sugar", "spice", "masala", "vinegar", "jam"]],
  ["Dairy & Eggs", ["milk", "egg", "paneer", "yogurt", "yoghurt", "curd", "butter", "cheese", "ghee", "cream"]],
  ["Grains", ["rice", "quinoa", "oat", "pasta", "penne", "bread", "atta", "flour", "noodle", "poha", "rava", "sourdough"]],
  ["Proteins", ["chicken", "meat", "mutton", "salmon", "fish", "prawn", "tofu", "dal", "lentil", "chickpea", "bean"]],
  ["Produce", ["avocado", "tomato", "onion", "pepper", "asparagus", "spinach", "garlic", "lemon", "lime", "potato", "carrot", "ginger", "chilli", "chili", "coriander", "banana", "apple", "mango", "cucumber", "cabbage", "mushroom", "lettuce", "greens"]],
];
const KNOWN = ["Produce", "Dairy & Eggs", "Grains", "Proteins", "Pantry", "Cooked"];

function hasWord(text: string, w: string): boolean {
  const parts = text.split(/[^a-z]+/);
  return parts.some((_, i) => parts.slice(i).join(" ").startsWith(w));
}

/** Which chip an item sits under: KS-4's `kitchenCategory` when present, else read from its category and name. */
export function ksCategoryOf(item: Pick<KitchenItem, "name" | "category"> & MaybeKs4): string {
  if (item.kitchenCategory) return item.kitchenCategory;
  const c = (item.category ?? "").trim().toLowerCase();
  const exact = KNOWN.find((k) => k.toLowerCase() === c);
  if (exact) return exact;
  if (c) for (const [k, words] of CATEGORY_WORDS) if (words.some((w) => hasWord(c, w))) return k;
  const n = item.name.toLowerCase();
  for (const [k, words] of NAME_WORDS) if (words.some((w) => hasWord(n, w))) return k;
  return "Pantry";
}

/** The item's base unit, as the prototype names it. */
export function ksUnitOf(item: Pick<KitchenItem, "dimension">): string {
  return item.dimension === "mass" ? "g" : item.dimension === "volume" ? "ml" : item.dimension === "pack" ? "pack" : "pcs";
}

/** "Today", "Tomorrow", "In 3 days", "Expired"; null without a use-by. */
export function ksUseByLabel(days: number | null): string | null {
  if (days === null) return null;
  if (days < 0) return "Expired";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface KsPantryRow {
  item: KitchenItem;
  name: string;
  unit: string;
  remaining: number;
  total: number;
  /** Price in major units (₹). */
  price: number;
  pct: number;
  low: boolean;
  mine: boolean;
  buyer: string;
  category: string;
  tag: string | null;
  note: string | null;
  useBy: string | null;
  /** Use-by within a day: the label shows rose. */
  urgent: boolean;
  daysToUseBy: number | null;
}

export interface KsRowContext {
  meId: string | null;
  names: ReadonlyMap<string, string | null | undefined>;
}

export function ksPantryRow(item: KitchenItem, ctx: KsRowContext): KsPantryRow {
  const k = item as KitchenItem & MaybeKs4;
  const remaining = round1(item.qtyLeftMilli / 1000);
  const total = round1(item.qtyBoughtMilli / 1000);
  const pct = Math.round((item.qtyLeftMilli / Math.max(1, item.qtyBoughtMilli)) * 100);
  const mine = item.pantry.kind === "personal" || (ctx.meId !== null && item.paidBy === ctx.meId);
  return {
    item,
    name: item.name,
    unit: ksUnitOf(item),
    remaining,
    total,
    price: item.priceMinor / 100,
    pct,
    low: pct < KS_LOW_PERCENT,
    mine,
    buyer: mine ? "You" : ctx.names.get(item.paidBy)?.trim() || "Someone",
    category: ksCategoryOf(k),
    tag: k.tag ?? null,
    note: item.note ?? null,
    useBy: ksUseByLabel(item.daysToUseBy),
    urgent: item.daysToUseBy !== null && item.daysToUseBy <= 1,
    daysToUseBy: item.daysToUseBy,
  };
}

/** The chips' Low count: rows under 25% left. */
export function ksLowCount(rows: readonly KsPantryRow[]): number {
  return rows.filter((r) => r.low).length;
}

/** Search across name, buyer, category, tag and note; then the chip; soonest use-by first (none last). */
export function ksFilterRows(rows: readonly KsPantryRow[], search: string, chip: KsPantryChip): KsPantryRow[] {
  const q = search.toLowerCase().trim();
  return rows
    .filter((r) => {
      if (q) {
        const hay = [r.name, r.buyer, r.category, r.tag ?? "", r.note ?? ""].map((s) => s.toLowerCase());
        if (!hay.some((s) => s.includes(q))) return false;
      }
      if (chip === "Low") return r.low;
      if (chip !== "All") return r.category === chip;
      return true;
    })
    .sort((a, b) => (a.daysToUseBy ?? Number.POSITIVE_INFINITY) - (b.daysToUseBy ?? Number.POSITIVE_INFINITY));
}

/** The kitchen picker's subline: "Personal · Private · 4 items" / "3 members · 12 items". */
export function ksPantrySubline(pantry: Pantry, members: number | null, items: number): string {
  const who = pantry.kind === "personal" ? "Personal · Private" : `${members ?? 0} members`;
  return `${who} · ${items} items`;
}

/** A row in the kitchen sheet: "Personal · No Spliteco splits · 4 items" / "3 members · Shared · 12 items". */
export function ksPickerSubline(pantry: Pantry, members: number | null): string {
  const who = pantry.kind === "personal" ? "Personal · No Spliteco splits" : `${members ?? 0} members · Shared`;
  return `${who} · ${pantry.itemCount} items`;
}

/** What `amount` of the item costs whoever uses it (prototype: base / bought × price, to the paisa). */
export function ksSplitCost(row: Pick<KsPantryRow, "total" | "price">, base: number): number {
  return Math.round((base / Math.max(1, row.total)) * row.price * 100) / 100;
}

// ── Swipe right to use (prototype setupPantrySwipeToUse) ─────────────────

/** Vertical movement past this before the lock lets the list scroll. */
export const KS_SWIPE_SCROLL_PX = 10;
/** Horizontal movement past this locks the swipe. */
export const KS_SWIPE_LOCK_PX = 12;
/** At or under this (once locked) the swipe reads "Cancelled". */
export const KS_SWIPE_CANCEL_PX = 18;

export type KsSwipeView =
  | { kind: "cancel"; pillVisible: boolean }
  | { kind: "measure"; qty: number; ratio: number; cost: number; pill: string };

/** Snapping: pcs to whole pieces (≥1); 500+ bought to tens (≥10); else fives (≥5); never above what is left. */
export function ksSwipeQty(row: Pick<KsPantryRow, "unit" | "remaining" | "total">, ratio: number): number {
  let q: number;
  if (row.unit === "pcs" || row.unit === "pack") q = Math.max(1, Math.round(ratio * row.remaining));
  else if (row.total >= 500) q = Math.max(10, Math.round((ratio * row.remaining) / 10) * 10);
  else q = Math.max(5, Math.round((ratio * row.remaining) / 5) * 5);
  return Math.min(row.remaining, q);
}

/** What the row shows `dx` px into a locked swipe on a card `width` px wide. */
export function ksSwipeView(row: KsPantryRow, dx: number, width: number, formatINR: (n: number, dec?: boolean) => string): KsSwipeView {
  if (dx <= KS_SWIPE_CANCEL_PX) return { kind: "cancel", pillVisible: dx > 2 };
  const span = Math.max(200, width * 0.78);
  const ratio = Math.min(1, Math.max(0.05, (dx - KS_SWIPE_CANCEL_PX) / span));
  const qty = ksSwipeQty(row, ratio);
  const cost = ksSplitCost(row, qty);
  const pill = cost > 0 ? `Use ${qty} ${row.unit} · ${formatINR(cost, true)}` : `Use ${qty} ${row.unit}`;
  return { kind: "measure", qty, ratio, cost, pill };
}

// ── The Use sheet (prototype renderUseItemModal) ─────────────────────────

export interface KsUsePreset {
  label: string;
  amount: number;
  unit: string;
}

export function ksUsePresets(row: Pick<KsPantryRow, "unit" | "remaining">): KsUsePreset[] {
  if (row.unit === "ml")
    return [
      { label: "1 tbsp", amount: 1, unit: "tbsp" },
      { label: "100 ml", amount: 100, unit: "ml" },
      { label: "1 cup", amount: 1, unit: "cup" },
      { label: "500 ml", amount: 500, unit: "ml" },
    ];
  if (row.unit === "g")
    return [
      { label: "50 g", amount: 50, unit: "g" },
      { label: "100 g", amount: 100, unit: "g" },
      { label: "1 cup", amount: 1, unit: "cup" },
      { label: "250 g", amount: 250, unit: "g" },
    ];
  const u = row.unit;
  return [
    { label: u === "pcs" ? "1 pc" : `1 ${u}`, amount: 1, unit: u },
    { label: `2 ${u}`, amount: 2, unit: u },
    { label: `3 ${u}`, amount: 3, unit: u },
    { label: "All", amount: row.remaining, unit: u },
  ];
}

/** The measurements the select offers. */
export function ksUseUnits(row: Pick<KsPantryRow, "unit">): string[] {
  return Object.keys(KS_UNIT_CONVERSIONS[row.unit] ?? { [row.unit]: 1 });
}

/** Where the amount starts: 100 ml / 100 g / 1 piece, or what is left when less. */
export function ksUseDefault(row: Pick<KsPantryRow, "unit" | "remaining">): number {
  return Math.min(row.unit === "ml" || row.unit === "g" ? 100 : 1, row.remaining);
}

/** The amount in the item's base unit, never more than what is left. */
export function ksUseBase(row: Pick<KsPantryRow, "unit" | "remaining">, amount: number, unit: string): number {
  const factor = KS_UNIT_CONVERSIONS[row.unit]?.[unit] ?? 1;
  return Math.min(row.remaining, Math.max(0, amount) * factor);
}

/** The base amount in thousandths, as the use API counts it (at least one thousandth). */
export function ksBaseMilli(base: number): number {
  return Math.max(1, Math.round(base * 1000));
}
