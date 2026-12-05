/**
 * Groups and one group's page under the seven rules (Cookpool SM-11), as
 * pure view-models: a Groups row (your balance there as a number, no role
 * words), the group page's money line and its Settle up, the Balances
 * section's short lines, and the plain role words Settings uses.
 * Dependency-free apart from the app's pure helpers, so it is unit-testable.
 */

import type { KitchenTxn } from "@saas/contracts/kitchen";
import { settlementTitle, yourPartMinor } from "./activity";
import type { GroupRole } from "./groups";
import { memberLabel, type MemberNames } from "./members";
import { formatMinor } from "./money";

/** Activity rows a group's page shows before "See all". */
export const GROUP_ACTIVITY_ROWS = 5;
/** Dishes a group's page shows before "See all". */
export const GROUP_DISH_ROWS = 3;

/** A role in Settings, in plain words ("Can only view", not "Viewer"); null for a member, the usual case. */
export function roleWords(role: GroupRole | null): string | null {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Admin";
  if (role === "viewer") return "Can only view";
  return null;
}

// ── The approved board (RV-17, RvGroup) ─────────────────────────────

function firstWord(label: string): string {
  return label.split(" ")[0] || label;
}

function whole(minor: number, currency: string): string {
  const text = formatMinor(Math.abs(minor), currency);
  return minor % 100 === 0 ? text.replace(/\.00$/, "") : text;
}

/**
 * A Latest row's one line (RvGroup): who did what, first names — "Meera
 * cooked Egg fried rice", "Dev used Oil", "You paid Gas cylinder", "Spinach
 * went to waste", "Anu paid you · UPI".
 */
export function latestTitle(
  txn: Pick<KitchenTxn, "kind" | "title" | "createdBy" | "splits" | "method">,
  meId: string | null,
  names?: MemberNames | null,
): string {
  const who = (id: string) => firstWord(memberLabel(id, meId, names));
  switch (txn.kind) {
    case "expense": {
      const payer = txn.splits.find((s) => s.paidMinor > 0)?.subjectId ?? txn.createdBy;
      return `${who(payer)} paid ${txn.title}`;
    }
    case "dish":
      return `${who(txn.createdBy)} cooked ${txn.title}`;
    case "use": {
      // Your item, used by someone else, is "your oil" (RvGroup): you are the one paid for it.
      const owner = txn.splits.find((s) => s.paidMinor > 0)?.subjectId ?? null;
      const yours = meId !== null && owner === meId && txn.createdBy !== meId;
      return yours ? `${who(txn.createdBy)} used your ${lowerFirst(txn.title)}` : `${who(txn.createdBy)} used ${txn.title}`;
    }
    case "waste":
      return `${txn.title} went to waste`;
    case "settlement":
      return settlementTitle(txn, meId, names);
    default:
      return txn.title;
  }
}

/** "Oil" → "oil" for "your oil"; a name that starts with capitals ("UPI", "MTR mix") stays. */
function lowerFirst(title: string): string {
  return /^[A-Z][a-z]/.test(title) ? title[0]!.toLowerCase() + title.slice(1) : title;
}

/** A Latest fact's colour: money back, money you owe, waste (red), or muted. */
export type LatestTone = "owed" | "owe" | "waste" | "settled";

/**
 * A Latest row's one coloured fact, from your view (RvGroup, RV-23):
 * - what came back to you, "+₹92" (blue);
 * - your share of something, "₹38 you" (orange), or of waste, "₹8 you" (red);
 * - a payment, the money that moved, muted: "₹500";
 * - a dish you weren't in, what a portion cost, muted: "₹31 a portion";
 * - anything else that doesn't name you, its total, muted.
 */
export function latestFact(txn: Pick<KitchenTxn, "kind" | "splits" | "totalMinor" | "currency">, meId: string | null): { text: string; tone: LatestTone } {
  const mine = yourPartMinor(txn, meId);
  if (txn.kind === "settlement") return { text: whole(mine ? mine : txn.totalMinor, txn.currency), tone: "settled" };
  if (mine === null) {
    if (txn.kind === "dish") {
      const portion = Math.min(...txn.splits.map((s) => s.owedMinor).filter((m) => m > 0));
      if (Number.isFinite(portion)) return { text: `${whole(portion, txn.currency)} a portion`, tone: "settled" };
    }
    return { text: whole(txn.totalMinor, txn.currency), tone: "settled" };
  }
  if (mine === 0) return { text: whole(0, txn.currency), tone: "settled" };
  if (mine > 0) return { text: `+${whole(mine, txn.currency)}`, tone: "owed" };
  return { text: `${whole(mine, txn.currency)} you`, tone: txn.kind === "waste" ? "waste" : "owe" };
}
