/**
 * Add and scan (cookpool-shared-kitchen KS-5), the pure half: the prototype's
 * 28-item KITCHEN_CATALOGUE (the worker's foods list carries no default amount
 * or price, so the catalogue ships here) merged with the kitchen's past items,
 * the catalogue search, the configure draft, its L/kg normalization and the
 * create bodies. Dependency-free, so it is unit-testable.
 */

import type { AiReceiptLine, CreateGroupItemRequest } from "@saas/contracts/kitchen";

export interface KsCatalogueItem {
  id: string;
  name: string;
  /** The prototype's display category ("Dairy & Eggs", "Produce", …). */
  category: string;
  unit: KsDraftUnit;
  defaultQty: number;
  /** Rupees. */
  price: number;
  /** Use within this many days. */
  days: number;
}

export const KS_DRAFT_UNITS = ["ml", "L", "g", "kg", "pcs"] as const;
export type KsDraftUnit = (typeof KS_DRAFT_UNITS)[number];
export const KS_QUICK_TAGS = ["Breakfast", "Dinner", "Urgent", "Organic", "Shared"] as const;

const c = (id: string, name: string, category: string, unit: KsDraftUnit, defaultQty: number, price: number, days: number): KsCatalogueItem => ({
  id,
  name,
  category,
  unit,
  defaultQty,
  price,
  days,
});

export const KITCHEN_CATALOGUE: readonly KsCatalogueItem[] = [
  c("cat_milk", "Fresh Milk", "Dairy & Eggs", "ml", 1000, 64, 4),
  c("cat_eggs", "Organic Eggs", "Dairy & Eggs", "pcs", 12, 144, 10),
  c("cat_paneer", "Paneer Block", "Dairy & Eggs", "g", 200, 110, 5),
  c("cat_yogurt", "Greek Yogurt", "Dairy & Eggs", "g", 400, 120, 7),
  c("cat_butter", "Salted Butter", "Dairy & Eggs", "g", 250, 145, 30),
  c("cat_cheese", "Cheddar Cheese", "Dairy & Eggs", "g", 200, 195, 21),
  c("cat_avocado", "Avocados", "Produce", "pcs", 4, 280, 4),
  c("cat_tomato", "Tomatoes", "Produce", "g", 500, 45, 6),
  c("cat_onion", "Red Onions", "Produce", "g", 1000, 60, 14),
  c("cat_pepper", "Red Bell Pepper", "Produce", "pcs", 3, 90, 6),
  c("cat_asparagus", "Asparagus", "Produce", "g", 200, 160, 4),
  c("cat_spinach", "Baby Spinach", "Produce", "g", 250, 55, 4),
  c("cat_garlic", "Garlic Bulbs", "Produce", "pcs", 5, 40, 25),
  c("cat_lemon", "Lemons", "Produce", "pcs", 6, 48, 10),
  c("cat_rice", "Basmati Rice", "Grains", "g", 1000, 165, 120),
  c("cat_quinoa", "Quinoa", "Grains", "g", 500, 220, 90),
  c("cat_oats", "Rolled Oats", "Grains", "g", 1000, 190, 120),
  c("cat_pasta", "Penne Pasta", "Grains", "g", 500, 135, 180),
  c("cat_bread", "Sourdough Bread", "Grains", "pcs", 10, 110, 4),
  c("cat_chicken", "Chicken Breast", "Proteins", "g", 500, 240, 3),
  c("cat_salmon", "Atlantic Salmon", "Proteins", "g", 300, 540, 2),
  c("cat_tofu", "Firm Tofu", "Proteins", "g", 200, 95, 6),
  c("cat_oliveoil", "Olive Oil", "Pantry", "ml", 500, 480, 180),
  c("cat_coconut", "Coconut Oil", "Pantry", "ml", 500, 190, 180),
  c("cat_coffee", "Espresso Beans", "Pantry", "g", 250, 390, 60),
  c("cat_almond", "Almond Butter", "Pantry", "g", 250, 340, 60),
  c("cat_honey", "Wild Honey", "Pantry", "ml", 250, 210, 365),
  c("cat_soy", "Soy Sauce", "Pantry", "ml", 250, 115, 180),
];

/** The API's category id for a display category (anything else is sent as "other"). */
const API_CATEGORY: Record<string, string> = {
  "dairy & eggs": "dairy",
  produce: "veg",
  grains: "grains",
  proteins: "protein",
  pantry: "other",
};
const DISPLAY_CATEGORY: Record<string, string> = {
  dairy: "Dairy & Eggs",
  veg: "Produce",
  fruit: "Produce",
  grains: "Grains",
  protein: "Proteins",
  spices: "Pantry",
  other: "Pantry",
};

export function apiCategory(display: string): string {
  return API_CATEGORY[display.toLowerCase()] ?? "other";
}
export function displayCategory(api: string | null | undefined): string {
  return (api && DISPLAY_CATEGORY[api.toLowerCase()]) || "Pantry";
}

function asDraftUnit(u: string | null | undefined): KsDraftUnit {
  return (KS_DRAFT_UNITS as readonly string[]).includes(u ?? "") ? (u as KsDraftUnit) : "pcs";
}

export interface KsPastItem {
  name: string;
  category: string;
  unit: string;
  /** In `unit`. */
  quantity: number;
  priceMinor: number;
}

/** The catalogue, then each past item whose name it doesn't already have (once per name). */
export function mergeCatalogue(past: readonly KsPastItem[]): KsCatalogueItem[] {
  const out = [...KITCHEN_CATALOGUE];
  const seen = new Set(out.map((x) => x.name.trim().toLowerCase()));
  for (const p of past) {
    const key = p.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `past_${key}`,
      name: p.name.trim(),
      category: displayCategory(p.category),
      unit: asDraftUnit(p.unit),
      defaultQty: p.quantity > 0 ? p.quantity : 1,
      price: Math.round(p.priceMinor / 100),
      days: 7,
    });
  }
  return out;
}

/** The prototype's filter: name or category contains the query. */
export function filterCatalogue(items: readonly KsCatalogueItem[], q: string): KsCatalogueItem[] {
  const t = q.trim().toLowerCase();
  if (!t) return [...items];
  return items.filter((x) => x.name.toLowerCase().includes(t) || x.category.toLowerCase().includes(t));
}

export interface KsAddDraft {
  name: string;
  category: string;
  unit: KsDraftUnit;
  qty: number;
  price: number;
  days: number;
  boughtBy: string | null;
  tag: string;
  note: string;
}

export function draftOf(item: KsCatalogueItem, boughtBy: string | null): KsAddDraft {
  return { name: item.name, category: item.category, unit: item.unit, qty: item.defaultQty, price: item.price, days: item.days, boughtBy, tag: "", note: "" };
}

/** The Configure "{q}" fallback's draft (prototype: Pantry, 1 pcs, ₹100, 7 days). */
export function configureDraft(q: string, boughtBy: string | null): KsAddDraft {
  return { name: q.replace(/'/g, "").trim(), category: "Pantry", unit: "pcs", qty: 1, price: 100, days: 7, boughtBy, tag: "", note: "" };
}

/** L → ml and kg → g (×1000), as the prototype's commitAddDraft. */
export function normalizeQty(qty: number, unit: KsDraftUnit): { qty: number; unit: "ml" | "g" | "pcs" } {
  const n = Number(qty) || 1;
  if (unit === "L") return { qty: n * 1000, unit: "ml" };
  if (unit === "kg") return { qty: n * 1000, unit: "g" };
  return { qty: n, unit };
}

/** The note sent: the tag (the API has no tag field) before the note, "Breakfast · for Sunday". */
export function noteWithTag(tag: string, note: string): string | null {
  const parts = [tag.trim(), note.trim()].filter(Boolean);
  return parts.length ? parts.join(" · ").slice(0, 80) : null;
}

export function addDays(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(1, Math.round(days)));
  return d.toISOString().slice(0, 10);
}

/** The create body for a draft (group fields only when `group`). */
export function createBody(draft: KsAddDraft, opts: { today: string; group: boolean; currency: string }): CreateGroupItemRequest {
  const { qty, unit } = normalizeQty(draft.qty, draft.unit);
  const body: CreateGroupItemRequest = {
    name: draft.name.trim(),
    category: apiCategory(draft.category),
    quantity: qty,
    unit,
    priceMinor: Math.max(0, Math.round((Number(draft.price) || 0) * 100)),
    currency: opts.currency,
    expiresOn: addDays(opts.today, draft.days || 7),
    note: noteWithTag(draft.tag, draft.note),
  };
  if (opts.group && draft.boughtBy) body.paidBy = draft.boughtBy;
  return body;
}

/** The shopping-list body for a draft (`target="list"`): qtyMilli in thousandths of the base unit. */
export function listBody(draft: KsAddDraft): { name: string; qtyMilli: number; unit: string } {
  const { qty, unit } = normalizeQty(draft.qty, draft.unit);
  return { name: draft.name.trim(), qtyMilli: Math.round(qty * 1000), unit };
}

/** A receipt line as a queue draft: the catalogue's category and days when the name matches. */
export function draftOfReceiptLine(line: AiReceiptLine, boughtBy: string | null): KsAddDraft | null {
  const name = (line.name ?? line.text).trim();
  if (!name) return null;
  const known = KITCHEN_CATALOGUE.find((x) => x.name.toLowerCase() === name.toLowerCase());
  const unit = asDraftUnit(line.unit);
  return {
    name,
    category: known?.category ?? "Pantry",
    unit,
    qty: line.quantity && line.quantity > 0 ? line.quantity : 1,
    price: line.priceMinor ? Math.round(line.priceMinor / 100) : 0,
    days: known?.days ?? 7,
    boughtBy,
    tag: "",
    note: "",
  };
}
