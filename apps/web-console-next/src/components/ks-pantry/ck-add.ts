/**
 * Pure state, snap math, and batch-draft helpers for the Camera-first Add page (CK-4).
 * Dependency-free so every rule is unit-tested.
 */

import type { KsAddDraft, KsCatalogueItem, KsDraftUnit } from "./catalogue";

export type CkAddSnap = "full" | "rest" | "cam-max";
export type CkScanKind = "item" | "receipt";

export const CK_ADD_SNAP_Y: Readonly<Record<CkAddSnap, number>> = {
  full: 0,
  rest: 294,
  "cam-max": 540,
};

export const CK_ADD_UNITS = ["g", "kg", "ml", "L", "pcs", "cup", "tbsp", "tsp"] as const;
export type CkAddUnit = (typeof CK_ADD_UNITS)[number];

export const CK_QUICK_TAGS = ["Breakfast", "Dinner", "Urgent", "Organic", "Shared"] as const;

export interface CkAddRow {
  rowId: string;
  name: string;
  category: string;
  unit: CkAddUnit;
  qty: number;
  /** Raw editable text for Qty so users can clear/replace the first digit freely. */
  qtyText: string;
  price: number;
  /** Raw editable text for Price so users can clear/replace the first digit freely. */
  priceText: string;
  days: number;
  checked: boolean;
  tag: string;
  note: string;
  recentOrder: number;
}

export interface CkDetectedItem {
  name: string;
  category: string;
  unit: CkAddUnit;
  qty: number;
  price: number;
  days?: number;
}

/** Camera stage height in px for a given drawer Y offset (smoothly grows from 224px to 468px). */
export function camHeightFor(y: number): number {
  const clamped = Math.min(560, Math.max(0, y));
  if (clamped <= CK_ADD_SNAP_Y.rest) return 224;
  return Math.round(224 + ((clamped - CK_ADD_SNAP_Y.rest) / (CK_ADD_SNAP_Y["cam-max"] - CK_ADD_SNAP_Y.rest)) * 244);
}

/** Resolve next snap state after a pointer drag or tap on the drawer handle. */
export function nextSnapFromDrag(
  startDrawerY: number,
  curY: number,
  dy: number,
  moved: boolean,
  currentSnap: CkAddSnap,
): CkAddSnap {
  if (!moved) return currentSnap === "full" ? "rest" : "full";
  if (dy < -30) return startDrawerY > 350 ? "rest" : "full";
  if (dy > 30) return startDrawerY < 150 ? "rest" : "cam-max";
  return curY < 147 ? "full" : curY > 417 ? "cam-max" : "rest";
}

/** Resolve next snap state on wheel scroll over the drawer. */
export function nextSnapFromWheel(deltaY: number, atTop: boolean, currentSnap: CkAddSnap): CkAddSnap | null {
  if (deltaY > 8 && currentSnap !== "full") {
    return currentSnap === "cam-max" ? "rest" : "full";
  }
  if (deltaY < -8 && atTop && currentSnap !== "cam-max") {
    return currentSnap === "full" ? "rest" : "cam-max";
  }
  return null;
}

/** Build the initial Hevy-style rows from the catalogue, floating recently used items to the top. */
export function buildInitialAddRows(
  catalogue: readonly KsCatalogueItem[],
  recentNames: readonly string[] = [],
): CkAddRow[] {
  const lowerRecent = recentNames.map((n) => n.trim().toLowerCase()).filter(Boolean);
  const rows: CkAddRow[] = catalogue.map((c) => {
    const idx = lowerRecent.indexOf(c.name.toLowerCase());
    return {
      rowId: c.id,
      name: c.name,
      category: c.category,
      unit: c.unit,
      qty: c.defaultQty,
      qtyText: String(c.defaultQty),
      price: c.price,
      priceText: String(c.price),
      days: c.days,
      checked: false,
      tag: idx !== -1 ? "Recent" : "",
      note: "",
      recentOrder: idx !== -1 ? idx : 9999,
    };
  });
  rows.sort((a, b) => a.recentOrder - b.recentOrder);
  return rows;
}

/** Filter add rows by search query (matches item name or category). */
export function filterAddRows(rows: readonly CkAddRow[], query: string): CkAddRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rows];
  return rows.filter((r) => r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
}

/** Merge camera/receipt-detected items into the batch list, ticking them and moving them to the top. */
export function mergeDetectedRows(
  rows: readonly CkAddRow[],
  detected: readonly CkDetectedItem[],
  isReceipt: boolean,
): CkAddRow[] {
  let next = [...rows];
  for (const it of detected) {
    const key = it.name.trim().toLowerCase();
    if (!key) continue;
    const existing = next.find((r) => r.name.toLowerCase() === key);
    if (existing) {
      const nextQty = it.qty > 0 ? it.qty : existing.qty;
      const nextPrice = it.price >= 0 ? it.price : existing.price;
      const updated: CkAddRow = {
        ...existing,
        qty: nextQty,
        qtyText: String(nextQty),
        price: nextPrice,
        priceText: String(nextPrice),
        unit: it.unit || existing.unit,
        checked: true,
        tag: isReceipt ? "Receipt" : existing.tag,
      };
      next = [updated, ...next.filter((r) => r.rowId !== existing.rowId)];
    } else {
      const nextQty = it.qty > 0 ? it.qty : 1;
      const nextPrice = Math.max(0, it.price || 0);
      next = [
        {
          rowId: `cap_${key}_${next.length}`,
          name: it.name.trim(),
          category: it.category || "Pantry",
          unit: it.unit || "pcs",
          qty: nextQty,
          qtyText: String(nextQty),
          price: nextPrice,
          priceText: String(nextPrice),
          days: it.days ?? 7,
          checked: true,
          tag: isReceipt ? "Receipt" : "",
          note: "",
          recentOrder: -1,
        },
        ...next,
      ];
    }
  }
  return next;
}

function toDraftUnit(unit: CkAddUnit): { unit: KsDraftUnit; factor: number } {
  switch (unit) {
    case "g":
    case "kg":
    case "ml":
    case "L":
    case "pcs":
      return { unit, factor: 1 };
    case "cup":
      return { unit: "ml", factor: 240 };
    case "tbsp":
      return { unit: "ml", factor: 15 };
    case "tsp":
      return { unit: "ml", factor: 5 };
  }
}

/** Sanitize decimal text input: allows empty string, digits, and at most one decimal point. */
export function sanitizeDecimalText(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
}

/** Update a row's editable qty or price text without snapping back when cleared to "". */
export function editRowNumericField(row: CkAddRow, field: "qty" | "price", raw: string): CkAddRow {
  const text = sanitizeDecimalText(raw);
  const parsed = text === "" || text === "." ? null : parseFloat(text);
  if (field === "qty") {
    return {
      ...row,
      qtyText: text,
      qty: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
    };
  }
  return {
    ...row,
    priceText: text,
    price: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
  };
}

/** Normalize a row's qty or price text on blur (qty defaults to 1 if empty/0, price to 0). */
export function commitRowNumericField(row: CkAddRow, field: "qty" | "price"): CkAddRow {
  if (field === "qty") {
    const parsed = parseFloat(row.qtyText);
    const qty = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    return { ...row, qty, qtyText: String(qty) };
  }
  const parsed = parseFloat(row.priceText);
  const price = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  return { ...row, price, priceText: String(price) };
}

/** Convert ticked batch rows into KsAddDraft entries ready for `useKsAddDrafts`. */
export function toKsAddDrafts(rows: readonly CkAddRow[], buyerId: string | null): KsAddDraft[] {
  return rows
    .filter((r) => r.checked)
    .map((r) => {
      const conv = toDraftUnit(r.unit);
      return {
        name: r.name,
        category: r.category,
        unit: conv.unit,
        qty: Math.max(0.1, Math.round(r.qty * conv.factor * 100) / 100),
        price: Math.max(0, r.price),
        days: r.days || 7,
        boughtBy: buyerId,
        tag: r.tag,
        note: r.note,
      };
    });
}
