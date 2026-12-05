import type { DishModeSplitRequest, DishSplitBy, KitchenDish } from "@saas/contracts/kitchen";
import { formatINR } from "./format";
import { PERSONAL_KITCHEN } from "./cook";

/**
 * The Cooked Dishes drawer and the Finalize sheet's maths (cookpool-shared-kitchen
 * KS-7; prototype `openCookedDrawer`, `openFinalizeDishModal`, `computeDishShares`,
 * parity-inventory §3.7, §3.8, §4 "Dish shares"). Money is in paise; every split
 * adds up to the dish's total (largest remainder, ties to the earlier member) —
 * the worker resolves the same `{ mode, members }` the same way.
 */

export const COOKED_SHEET = "cooked";
export const FINALIZE_SHEET = "finalize";

export const SPLIT_MODES: readonly { id: DishSplitBy; label: string }[] = [
  { id: "equal", label: "Equal" },
  { id: "servings", label: "Servings" },
  { id: "exact", label: "Exact ₹" },
  { id: "percent", label: "%" },
];

const MODE_WORD: Record<DishSplitBy, string> = { equal: "equal", servings: "servings", exact: "exact", percent: "%" };

// ── The drawer ────────────────────────────────────────────────────

/** The cook's own dishes in the active kitchen, newest first (canceled ones left out). */
export function cookedInKitchen(dishes: readonly KitchenDish[], kitchen: string, meId: string | null, limit = 20): KitchenDish[] {
  return dishes
    .filter((d) => d.cook === meId && d.state !== "canceled")
    .filter((d) => (kitchen === PERSONAL_KITCHEN ? d.orgId === null : d.orgId === kitchen))
    .slice(0, limit);
}

/** Servings as the prototype counts them: the dish's portions. */
export function dishServings(dish: Pick<KitchenDish, "portionsHalf">): number {
  return dish.portionsHalf / 2;
}

/** "Today", "Yesterday", else "3 Dec". */
export function dateLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** "{date} · {servings} servings · ₹{cost}". */
export function dishMeta(dish: Pick<KitchenDish, "cookedAt" | "portionsHalf" | "totalMinor">, now?: Date): string {
  return `${dateLabel(dish.cookedAt, now)} · ${dishServings(dish)} servings · ${formatINR(dish.totalMinor / 100)}`;
}

/** Split ✓ once finalized (or sent to SplitEco from this sheet); else Pending. */
export function isSplit(dish: Pick<KitchenDish, "state" | "id">, sent: ReadonlySet<string> = new Set()): boolean {
  return dish.state === "finalized" || sent.has(dish.id);
}

/** In the pantry: open for the kitchen to claim, or its leftovers there after finalize. */
export function isInPantry(dish: Pick<KitchenDish, "state" | "leftoverItemId">): boolean {
  return dish.state === "open" || dish.leftoverItemId !== null;
}

/** What Post to Pantry does for a dish: post it, say it is already there, or why it cannot. */
export function postAction(dish: Pick<KitchenDish, "state" | "leftoverItemId" | "orgId">): "post" | "already" | "personal" | "closed" {
  if (isInPantry(dish)) return "already";
  if (dish.orgId === null) return "personal";
  if (dish.state === "draft") return "post";
  return "closed";
}

// ── The Finalize sheet ────────────────────────────────────────────

export interface FinalizeDraft {
  mode: DishSplitBy;
  /** Everyone in the kitchen, in the order shown. */
  pool: string[];
  /** Who is in the split (never empty). */
  included: string[];
  servings: Record<string, number>;
  /** As typed, in rupees. */
  exact: Record<string, string>;
  /** As typed, 0–100. */
  pct: Record<string, string>;
}

/** Largest remainder: `total` by `weights`, ties to the earlier one. Zero weights get nothing. */
export function largestRemainder(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((r) => Math.floor(r + 1e-9));
  let left = total - out.reduce((s, n) => s + n, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r + 1e-9) })).filter((x) => weights[x.i]! > 0);
  order.sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; left > 0 && order.length > 0; k = (k + 1) % order.length, left -= 1) out[order[k]!.i]! += 1;
  return out;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const rupees = (minor: number) => (minor / 100).toFixed(2).replace(/\.00$/, "");

/** Defaults on open (prototype): servings 1 each, exact total ÷ n, % round1(100 ÷ n). */
function defaults(totalMinor: number, included: readonly string[]) {
  const n = Math.max(1, included.length);
  const equal = largestRemainder(totalMinor, included.map(() => 1));
  return {
    servings: Object.fromEntries(included.map((id) => [id, 1])),
    exact: Object.fromEntries(included.map((id, i) => [id, rupees(equal[i] ?? 0)])),
    pct: Object.fromEntries(included.map((id) => [id, String(round1(100 / n))])),
  };
}

/**
 * The sheet's starting point. A dish with saved exact shares (a draft, or a
 * finalized split) opens on them — Equal when they are even to the paisa,
 * else Exact; otherwise Equal among the kitchen.
 */
export function draftFromDish(dish: Pick<KitchenDish, "shares" | "totalMinor">, pool: readonly string[], meId: string | null): FinalizeDraft {
  const people = pool.length > 0 ? [...pool] : meId ? [meId] : [];
  const saved = dish.shares.filter((s) => s.exactMinor !== null || (s.portionsHalf ?? 0) > 0);
  const savedIds = saved.map((s) => s.subjectId);
  const fullPool = [...people, ...savedIds.filter((id) => !people.includes(id))];
  const included = saved.length > 0 ? fullPool.filter((id) => savedIds.includes(id)) : fullPool;
  const base = defaults(dish.totalMinor, included);
  const draft: FinalizeDraft = { mode: "equal", pool: fullPool, included, ...base };
  if (saved.length === 0) return draft;
  if (saved.every((s) => s.exactMinor === null)) {
    // Claimed portions: Servings, by what each claimed.
    return { ...draft, mode: "servings", servings: Object.fromEntries(saved.map((s) => [s.subjectId, Math.max(1, Math.round((s.portionsHalf ?? 2) / 2))])) };
  }
  const amounts = included.map((id) => saved.find((s) => s.subjectId === id)?.exactMinor ?? 0);
  const even = largestRemainder(dish.totalMinor, included.map(() => 1));
  const isEven = amounts.every((a, i) => a === even[i]);
  return isEven ? draft : { ...draft, mode: "exact", exact: Object.fromEntries(included.map((id, i) => [id, rupees(amounts[i]!)])) };
}

export function setDishSplitMode(draft: FinalizeDraft, mode: DishSplitBy): FinalizeDraft {
  return { ...draft, mode };
}

export function stepDishServing(draft: FinalizeDraft, subjectId: string, delta: number): FinalizeDraft {
  const next = Math.max(1, (draft.servings[subjectId] ?? 1) + delta);
  return { ...draft, servings: { ...draft.servings, [subjectId]: next } };
}

export function updateDishCustomInput(draft: FinalizeDraft, kind: "exact" | "pct", subjectId: string, value: string): FinalizeDraft {
  return { ...draft, [kind]: { ...draft[kind], [subjectId]: value } };
}

/** Tap a member: in or out of the split — never the last one out. New members start at the defaults. */
export function toggleDishSplitMember(draft: FinalizeDraft, subjectId: string, totalMinor: number): FinalizeDraft {
  const on = draft.included.includes(subjectId);
  if (on && draft.included.length <= 1) return draft;
  const included = on ? draft.included.filter((id) => id !== subjectId) : draft.pool.filter((id) => id === subjectId || draft.included.includes(id));
  const base = defaults(totalMinor, included);
  return {
    ...draft,
    included,
    servings: { ...base.servings, ...pick(draft.servings, included) },
    exact: on ? { ...base.exact, ...pick(draft.exact, included) } : base.exact,
    pct: on ? { ...base.pct, ...pick(draft.pct, included) } : base.pct,
  };
}

function pick<T>(rec: Record<string, T>, ids: readonly string[]): Record<string, T> {
  return Object.fromEntries(ids.filter((id) => id in rec).map((id) => [id, rec[id]!]));
}

/** A typed rupee amount in paise (null when not a number ≥ 0). */
export function paiseOf(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

/** A typed percent in basis points (null when not 0–100). */
export function basisPointsOf(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : null;
}

export interface DishShares {
  /** Each member's share in paise (null: not in the split, or not a valid entry). */
  shares: Record<string, number | null>;
  /** Exact: paise still to place (negative when over). */
  leftMinor: number | null;
  /** %: basis points still to place (negative when over). */
  leftBp: number | null;
  /** Servings used: Σ servings in Servings mode, else the member count. */
  used: number;
  /** Everything adds up: Finalize can go. */
  ready: boolean;
}

/** `computeDishShares`: what each member pays in the current mode, and whether it adds up. */
export function computeDishShares(totalMinor: number, draft: FinalizeDraft): DishShares {
  const ids = draft.included;
  const shares: Record<string, number | null> = {};
  let leftMinor: number | null = null;
  let leftBp: number | null = null;
  let ready = ids.length > 0;
  if (draft.mode === "equal" || draft.mode === "servings") {
    const weights = ids.map((id) => (draft.mode === "servings" ? (draft.servings[id] ?? 1) : 1));
    largestRemainder(totalMinor, weights).forEach((a, i) => (shares[ids[i]!] = a));
  } else if (draft.mode === "exact") {
    let sum = 0;
    for (const id of ids) {
      const p = paiseOf(draft.exact[id]);
      shares[id] = p;
      if (p === null) ready = false;
      else sum += p;
    }
    leftMinor = totalMinor - sum;
    if (leftMinor !== 0) ready = false;
  } else {
    let sum = 0;
    const bps = ids.map((id) => basisPointsOf(draft.pct[id]));
    for (const bp of bps) {
      if (bp === null) ready = false;
      else sum += bp;
    }
    leftBp = 10_000 - sum;
    if (leftBp !== 0) ready = false;
    const amounts = ready ? largestRemainder(totalMinor, bps.map((b) => b ?? 0)) : bps.map((b) => (b === null ? null : Math.round((totalMinor * b) / 10_000)));
    amounts.forEach((a, i) => (shares[ids[i]!] = a));
  }
  const used = draft.mode === "servings" ? ids.reduce((s, id) => s + (draft.servings[id] ?? 1), 0) : ids.length;
  return { shares, leftMinor, leftBp, used, ready };
}

/** "₹12.50 left" / "₹3 over" for Exact; "20% left" / "5% over" for %; null when it adds up or does not apply. */
export function leftLabel(result: Pick<DishShares, "leftMinor" | "leftBp">): string | null {
  if (result.leftMinor !== null && result.leftMinor !== 0) {
    const amount = formatINR(Math.abs(result.leftMinor) / 100, result.leftMinor % 100 !== 0);
    return result.leftMinor > 0 ? `${amount} left` : `${amount} over`;
  }
  if (result.leftBp !== null && result.leftBp !== 0) {
    const pct = `${Math.abs(result.leftBp) / 100}%`;
    return result.leftBp > 0 ? `${pct} left` : `${pct} over`;
  }
  return null;
}

/** The worker's `{ mode, members }` for the shares and correct routes. */
export function modeRequest(draft: FinalizeDraft): DishModeSplitRequest {
  return {
    mode: draft.mode,
    members: draft.included.map((subjectId) => {
      if (draft.mode === "servings") return { subjectId, servings: draft.servings[subjectId] ?? 1 };
      if (draft.mode === "exact") return { subjectId, exactMinor: paiseOf(draft.exact[subjectId]) ?? 0 };
      if (draft.mode === "percent") return { subjectId, percentBp: basisPointsOf(draft.pct[subjectId]) ?? 0 };
      return { subjectId };
    }),
  };
}

export function finalizedToastText(mode: DishSplitBy, title: string): string {
  return `Finalized split (${MODE_WORD[mode]}) for "${title}"`;
}
