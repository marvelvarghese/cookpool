/**
 * Pure view-models for uneven item-usage shares and editing a live `use` move
 * (item-usage-splits IU-1). Dependency-free apart from contracts and kitchen
 * engine utilities so it is unit-testable.
 */

import type { KitchenItem, KitchenStockMove } from "@saas/contracts/kitchen";
import { findMeasure } from "@saas/contracts/kitchen";
import { amountUnits, parseTyped, type AmountPick, type PickItem } from "./amount-picker";
import { amountText } from "./item-use";
import { memberLabel, type MemberNames } from "./members";

export type ShareMode = "equal" | "shares";

export const DEFAULT_WEIGHT = 1;
export const MIN_WEIGHT = 0.5;
export const MAX_WEIGHT = 100;
export const WEIGHT_STEP = 0.5;

/** Clean a weight to half-steps (or up to 2 decimals) inside [MIN_WEIGHT, MAX_WEIGHT]. */
export function clampWeight(value: number): number {
  if (!Number.isFinite(value) || value < MIN_WEIGHT) return MIN_WEIGHT;
  if (value > MAX_WEIGHT) return MAX_WEIGHT;
  return Math.round(value * 100) / 100;
}

/** Step one person's share up or down by 0.5. */
export function stepWeight(current: number, delta: 1 | -1): number {
  const base = Number.isFinite(current) && current > 0 ? current : DEFAULT_WEIGHT;
  const next = delta > 0 ? Math.floor(base / WEIGHT_STEP) * WEIGHT_STEP + WEIGHT_STEP : Math.ceil(base / WEIGHT_STEP) * WEIGHT_STEP - WEIGHT_STEP;
  return clampWeight(next);
}

/** One weight per consumer in `consumers`' order (defaults to 1). */
export function weightsFor(consumers: readonly string[], weightsById: Readonly<Record<string, number>>): number[] {
  return consumers.map((id) => {
    const w = weightsById[id];
    return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : DEFAULT_WEIGHT;
  });
}

/** True when at least two consumers have differing weights (so `weights` should be sent). */
export function isUnevenWeights(weights: readonly number[]): boolean {
  if (weights.length < 2) return false;
  const first = weights[0]!;
  return weights.some((w) => Math.abs(w - first) > 1e-6);
}

/** Weights to send on a request: the array in `consumers`' order when in `shares` mode and uneven, else null (equal). */
export function requestWeights(
  mode: ShareMode,
  consumers: readonly string[],
  weightsById: Readonly<Record<string, number>>,
): number[] | null {
  if (mode !== "shares" || consumers.length < 2) return null;
  const list = weightsFor(consumers, weightsById);
  return isUnevenWeights(list) ? list : null;
}

/** Restore share mode and per-person weights from an existing move. */
export function initialShareState(move: Pick<KitchenStockMove, "consumers" | "weights">): {
  mode: ShareMode;
  weightsById: Record<string, number>;
} {
  const consumers = move.consumers ?? [];
  const weightsById: Record<string, number> = {};
  const list = move.weights && move.weights.length === consumers.length ? move.weights : null;
  consumers.forEach((id, i) => {
    weightsById[id] = list ? clampWeight(list[i]!) : DEFAULT_WEIGHT;
  });
  return {
    mode: list && isUnevenWeights(list) ? "shares" : "equal",
    weightsById,
  };
}

/**
 * Format a weight cleanly ("½", "1", "1½", "2", "2.25").
 */
export function weightLabel(w: number): string {
  const clean = Math.round(w * 100) / 100;
  const whole = Math.floor(clean);
  const frac = Math.round((clean - whole) * 100) / 100;
  if (frac === 0) return String(whole);
  if (frac === 0.5) return whole === 0 ? "½" : `${whole}½`;
  return String(clean);
}

/**
 * The item as it would stand once `move` is put back: used by `EditUseSheet`
 * so `AmountPicker` and `shareBreakdown` validate and price against the
 * restored stock (even when the item is currently `used_up`).
 */
export function restoredPickItem(
  item: KitchenItem,
  move: Pick<KitchenStockMove, "qtyMilli" | "costMinor">,
): KitchenItem {
  const qtyLeftMilli = Math.min(item.qtyBoughtMilli, item.qtyLeftMilli + move.qtyMilli);
  const worthMinor = Math.min(item.priceMinor, item.worthMinor + move.costMinor);
  return {
    ...item,
    qtyLeftMilli,
    worthMinor,
    state: item.state === "used_up" || item.state === "wasted" ? "active" : item.state,
  };
}

/**
 * Parse a move's measure label ("2 onions", "½ glass") back into a count +
 * measure id when it matches one of the item's measures.
 */
function matchMoveLabel(item: PickItem, label: string | null | undefined): { unitId: string; count: number } | null {
  if (!label || !item.measures || item.measures.length === 0) return null;
  const trimmed = label.trim();
  const space = trimmed.indexOf(" ");
  if (space <= 0) return null;
  const numPart = trimmed.slice(0, space);
  const wordPart = trimmed.slice(space + 1).trim().toLowerCase();
  const count = parseTyped(numPart);
  if (count === null) return null;
  const measure =
    findMeasure(item.measures, wordPart) ??
    item.measures.find((m) => m.many.toLowerCase() === wordPart);
  if (!measure) return null;
  return { unitId: `m:${measure.one.toLowerCase()}`, count };
}

/**
 * Prefill `AmountPicker` from a live `use` move against `restored` stock.
 */
export function initialEditPick(
  restored: PickItem,
  move: Pick<KitchenStockMove, "qtyMilli" | "unit" | "label">,
): AmountPick {
  const units = amountUnits(restored);
  const fallback = units[0]!;
  const isRest = move.qtyMilli >= restored.qtyLeftMilli;

  const fromLabel = matchMoveLabel(restored, move.label);
  if (fromLabel) {
    const u = units.find((x) => x.id === fromLabel.unitId);
    if (u) {
      return isRest
        ? { unit: u.id, count: 0, rest: true, how: "suggested" }
        : { unit: u.id, count: fromLabel.count, rest: false, how: "suggested" };
    }
  }

  const byMoveUnit = units.find((x) => x.kind === "unit" && x.unit === move.unit);
  if (byMoveUnit) {
    const count = Math.round((move.qtyMilli / byMoveUnit.perOneMilli) * 1e6) / 1e6;
    return isRest
      ? { unit: byMoveUnit.id, count: 0, rest: true, how: "suggested" }
      : { unit: byMoveUnit.id, count: Math.max(byMoveUnit.min, count), rest: false, how: "suggested" };
  }

  const count = Math.round((move.qtyMilli / fallback.perOneMilli) * 1e6) / 1e6;
  return isRest
    ? { unit: fallback.id, count: 0, rest: true, how: "suggested" }
    : { unit: fallback.id, count: Math.max(fallback.min, count), rest: false, how: "suggested" };
}

/** Friendly refusal message when saving an edit fails. */
export function editRefusal(
  error: { reason?: string | undefined; message: string; details?: Record<string, unknown> | undefined },
  ctx: { item: Pick<KitchenItem, "dimension" | "qtyLeftMilli">; meId: string | null; names?: MemberNames | null },
): string {
  const details = error.details ?? {};
  switch (error.reason) {
    case "insufficient_stock": {
      const left = typeof details["qtyLeftMilli"] === "number" ? (details["qtyLeftMilli"] as number) : ctx.item.qtyLeftMilli;
      return left > 0
        ? `Only ${amountText(left, ctx.item)} available to split now.`
        : "None left on this item now.";
    }
    case "already_reversed":
      return "This use was already edited or undone. Close and refresh to see the latest.";
    case "ask_first":
      return "You need permission from the buyer before editing this item.";
    case "stale":
      return "This item changed while you were editing. Try saving again.";
    case "not_in_group": {
      const gone = Array.isArray(details["subjectIds"])
        ? (details["subjectIds"] as unknown[]).filter((x): x is string => typeof x === "string")
        : [];
      const who = gone.map((id) => memberLabel(id, ctx.meId, ctx.names)).join(", ") || "Someone";
      return `${who} left the group, so they can't be on this split.`;
    }
    default:
      return error.message;
  }
}
