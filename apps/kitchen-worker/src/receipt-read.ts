import { AI_RECEIPT_MAX_LINES, type AiReceiptAdjustment } from "@saas/contracts/kitchen";
import { toMilli, type UnitKey } from "@saas/kitchen-engine/units";
import type { SplitecoScanReceipt } from "./spliteco-client.js";

// A receipt as SplitEco's /scan read it, in the shape the matcher takes
// (cookpool-on-spliteco SX-7, design §6). Cookpool has no AI of its own: the
// photo goes to SplitEco, which answers its items (name, quantity, charged
// total) and the bill's tax, charges, discount, tip and total. Pure.
//
// SplitEco does not say whether a line is food, so every item is read as
// food (the matcher then marks what it can't place "check"). It gives no
// unit either: an amount printed in the name ("Toor dal 1kg", "Milk 500 ml")
// is the line's amount, else the line is its quantity in pieces.

/** One line of the receipt. */
export interface ReadLine {
  text: string;
  /** The plain item name; null when only the printed text is known. */
  name: string | null;
  quantity: number | null;
  unit: UnitKey | null;
  milli: number | null;
  priceMinor: number;
  isFood: boolean;
  /** Read from a failed check (old AI-13 salvage): never `sure`. SplitEco's reads never set it. */
  unclear?: true;
}

export interface ReceiptRead {
  store: string | null;
  date: string | null;
  total: number | null;
  lines: ReadLine[];
  adjustments: AiReceiptAdjustment[];
  /** The adjustments' sum (taxes added, discounts, tips, charges), in minor units. */
  adjustmentsMinor: number;
}

const TEXT_MAX = 120;
const STORE_MAX = 80;

const clip = (text: string | null, max: number): string | null => {
  const trimmed = text?.replace(/\s+/g, " ").trim() ?? "";
  return trimmed === "" ? null : trimmed.slice(0, max);
};

const SIZE_UNITS: Record<string, UnitKey> = { kg: "kg", kgs: "kg", g: "g", gm: "g", gms: "g", gr: "g", ml: "ml", l: "L", ltr: "L", lt: "L" };

/** An amount printed in an item's name ("1kg", "500 ml"), times how many were bought; null when none. */
export function amountInName(name: string, count: number): { quantity: number; unit: UnitKey } | null {
  const m = name.match(/(\d+(?:\.\d+)?)\s*(kgs?|gms?|gr|g|ml|ltr|lt|l)\b/i);
  if (!m) return null;
  const size = Number(m[1]);
  const unit = SIZE_UNITS[m[2]!.toLowerCase()];
  if (!unit || !Number.isFinite(size) || size <= 0) return null;
  return { quantity: Math.round(size * count * 1e6) / 1e6, unit };
}

function line(item: SplitecoScanReceipt["items"][number]): ReadLine | null {
  const text = clip(item.name, TEXT_MAX);
  if (!text || !Number.isSafeInteger(item.totalCents) || item.totalCents < 0) return null;
  const count = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 1;
  const amount = amountInName(text, count) ?? { quantity: Math.round(count * 1e6) / 1e6, unit: "pcs" as UnitKey };
  let milli: number | null;
  try {
    milli = toMilli(amount.quantity, amount.unit);
  } catch {
    milli = null;
  }
  return {
    text,
    name: text,
    quantity: milli === null ? null : amount.quantity,
    unit: milli === null ? null : amount.unit,
    milli,
    priceMinor: item.totalCents,
    isFood: true,
  };
}

/** SplitEco's receipt as the matcher reads it. */
export function readSplitecoReceipt(receipt: SplitecoScanReceipt): ReceiptRead {
  const lines = receipt.items
    .slice(0, AI_RECEIPT_MAX_LINES)
    .map(line)
    .filter((l): l is ReadLine => l !== null);
  const adjustments: AiReceiptAdjustment[] = [];
  const add = (kind: AiReceiptAdjustment["kind"], label: string, cents: number | null, sign: 1 | -1) => {
    if (cents === null || !Number.isSafeInteger(cents) || cents === 0) return;
    adjustments.push({ kind, label, amountMinor: sign * Math.abs(cents) });
  };
  add("tax", receipt.taxLabel ?? "Tax", receipt.taxCents, 1);
  add("charge", "Charges", receipt.serviceCents, 1);
  add("charge", "Tip", receipt.tipCents, 1);
  add("discount", "Discount", receipt.discountCents, -1);
  const total = receipt.totalCents !== null && Number.isSafeInteger(receipt.totalCents) && receipt.totalCents >= 0 ? receipt.totalCents : null;
  return {
    store: clip(receipt.merchant, STORE_MAX),
    date: receipt.date && /^\d{4}-\d{2}-\d{2}$/.test(receipt.date) ? receipt.date : null,
    total,
    lines,
    adjustments,
    adjustmentsMinor: adjustments.reduce((sum, a) => sum + a.amountMinor, 0),
  };
}
