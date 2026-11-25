/**
 * cookpool-canvas CV-6: Kitchen's sheets and tray, as data — the Main
 * board's amount sheet (its before → after line and bar), the To buy sheet's
 * rows and button, the cook list's rows, and the tray's Cook, which carries
 * the picks into a cooking session. Pure, so unit-testable.
 */
import type { CookNowEntry, KitchenItem } from "@saas/contracts/kitchen";
import { qtyText } from "./quick-use";
import { addItemLine, blankSession, isEmptySession, setLineAmount, type CookSession } from "./cook-session";
import { AMOUNT_STEPS } from "./item-use";
import { cookNowPortionsHalf, cookNowStartFactor, type CookNowFilter } from "./cook-hub";
import { halvesText, lowerFirst, sessionHref } from "./recipes";
import { amountText, type NeedGroup } from "./shopping-list";

// ── The amount sheet ──────────────────────────────────────────────

export interface AmountBar {
  /** "1 L" — what is left now. */
  left: string;
  /** "750 ml" — what is left after this use. */
  after: string;
  /** The bar: now (the tint) and after (the primary), as "62%". */
  pctNow: string;
  pctAfter: string;
}

/** The board's "{left} → {after}" and its two-layer bar; the share is of what was bought. */
export function amountBar(item: Pick<KitchenItem, "qtyLeftMilli" | "qtyBoughtMilli" | "dimension">, useMilli: number): AmountBar {
  const left = Math.max(0, item.qtyLeftMilli);
  const after = Math.max(0, left - Math.max(0, useMilli));
  const full = Math.max(item.qtyBoughtMilli, left, 1);
  const pct = (n: number) => `${Math.round((n / full) * 1000) / 10}%`;
  return { left: qtyText(left, item.dimension), after: qtyText(after, item.dimension), pctNow: pct(left), pctAfter: pct(after) };
}

/** The sheet's main button: "Update" once picked, else "Add to used" (the board's). */
export function amountAddLabel(picked: boolean): string {
  return picked ? "Update" : "Add to used";
}

// ── The tray ──────────────────────────────────────────────────────

/** One pick the tray's Cook carries: the item and what the box would log. */
export interface CarriedPick {
  item: KitchenItem;
  /** In the item's base unit, thousandths. */
  qtyMilli: number;
  /** When the pick is in one of the item's measures ("2 katori"). */
  measure: { one: string; quantity: number } | null;
}

/**
 * Cook from the tray (the board's `openCook`): the picks become the
 * session's lines at their picked amounts — into the session already open
 * (nothing twice), else a new blank one.
 */
export function sessionWithPicks(current: CookSession | null, picks: readonly CarriedPick[], now: Date): CookSession {
  let s = current && !isEmptySession(current) ? current : blankSession(now);
  for (const p of picks) {
    const key = `i:${p.item.id}`;
    const had = s.lines.some((l) => l.key === key);
    s = addItemLine(s, p.item);
    if (had) continue;
    const line = s.lines.find((l) => l.key === key);
    if (!line) continue;
    if (p.measure && p.measure.one === line.unit) s = setLineAmount(s, key, Math.round(p.measure.quantity * 1000));
    else if (!p.measure && line.unit === AMOUNT_STEPS[p.item.dimension].unit) s = setLineAmount(s, key, p.qtyMilli);
  }
  return s;
}

// ── To buy ────────────────────────────────────────────────────────

export interface ToBuyRow {
  key: string;
  id: string;
  groupKey: string;
  name: string;
  /** "1 L · Low", "1 pack · You": the amount, then why. */
  line: string;
  got: boolean;
  canTick: boolean;
}

/** Every line on every pantry's list, flat as the board draws it; with more than one pantry, each line names its own. */
export function toBuyRows(groups: readonly NeedGroup[]): ToBuyRow[] {
  const many = groups.length > 1;
  return groups.flatMap((g) =>
    g.rows.map((r) => {
      const why = many ? `${r.fact} · ${g.title}` : r.fact;
      const amt = amountText(r.qtyMilli, r.unit);
      return { key: r.key, id: r.id, groupKey: g.key, name: r.name, line: amt ? `${amt} · ${why}` : why, got: r.got, canTick: g.canEdit };
    }),
  );
}

/** The sheet's button: "Got 2 · add prices" once something is ticked, else "Tick what you got" (quiet). */
export function shopButton(gotN: number): { label: string; ready: boolean } {
  return gotN > 0 ? { label: `Got ${gotN} · add prices`, ready: true } : { label: "Tick what you got", ready: false };
}

// ── What can I cook? ──────────────────────────────────────────────

export interface CookListRow {
  id: string;
  name: string;
  /** "Have all 5 · for 3" (get) or "Missing yogurt · for 2" (owe). */
  note: string;
  tone: "get" | "owe";
  /** "Start", or "+ yogurt" (puts it on To buy). */
  btn: string;
  startHref: string;
  missing: string | null;
}

/** The board's rows for one segment: Have all with Start, or Missing one with "+ that". */
export function cookListRows(entries: readonly CookNowEntry[], filter: CookNowFilter): CookListRow[] {
  return entries
    .filter((e) => (filter === "can" ? e.match.missing === 0 : e.match.missing === 1))
    .map((e) => {
      const forText = `for ${halvesText(cookNowPortionsHalf(e))}`;
      const startHref = sessionHref(e.recipe.id, cookNowStartFactor(e));
      if (filter === "can") return { id: e.recipe.id, name: e.recipe.name, note: `Have all ${e.match.lines} · ${forText}`, tone: "get" as const, btn: "Start", startHref, missing: null };
      const miss = e.match.missingNames[0] ?? null;
      return { id: e.recipe.id, name: e.recipe.name, note: `Missing ${lowerFirst(miss ?? "1")} · ${forText}`, tone: "owe" as const, btn: miss ? `+ ${lowerFirst(miss)}` : "Start", startHref, missing: miss };
    });
}
