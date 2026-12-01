// A kitchen's balances from SplitEco (cookpool-on-spliteco SX-7, design §6)
// as the card shows them: one headline (you owe / you're owed / settled up),
// a row per person you settle with, and Open in SplitEco. There is no settle
// up in Cookpool. Pure, so it is tested without a screen.

import type { KitchenBalanceAmount, KitchenBalances } from "@saas/contracts/kitchen";
import { formatMinor } from "./money";

export interface BalancesCardText {
  /** "You owe ₹350.00", "You're owed ₹120.00", "You're settled up". */
  title: string;
  tone: "owe" | "owed" | "even";
  /** One row per person: "You owe Anu" · "₹350.00". */
  rows: Array<{ key: string; label: string; amount: string; tone: "owe" | "owed" }>;
  /** Open in SplitEco. */
  href: string | null;
}

/** The card's text when SplitEco can't be reached. */
export const CANT_REACH_SPLITECO = "Can't reach SplitEco";

const sum = (list: readonly KitchenBalanceAmount[]) => list.map((a) => formatMinor(a.amountMinor, a.currency)).join(" + ");

export function balancesCardText(b: KitchenBalances): BalancesCardText {
  const owe = b.youOwe.length > 0;
  const owed = b.youAreOwed.length > 0;
  const title =
    owe && owed
      ? `You owe ${sum(b.youOwe)} · you're owed ${sum(b.youAreOwed)}`
      : owe
        ? `You owe ${sum(b.youOwe)}`
        : owed
          ? `You're owed ${sum(b.youAreOwed)}`
          : "You're settled up";
  return {
    title,
    tone: owe ? "owe" : owed ? "owed" : "even",
    rows: b.withYou.map((w) => ({
      key: `${w.splitecoUserId}:${w.currency}:${w.direction}`,
      label: w.direction === "you_owe" ? `You owe ${w.displayName || "someone"}` : `${w.displayName || "Someone"} owes you`,
      amount: formatMinor(w.amountMinor, w.currency),
      tone: w.direction === "you_owe" ? "owe" : "owed",
    })),
    href: b.splitecoUrl,
  };
}
