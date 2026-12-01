"use client";

import * as React from "react";
import { cookedSeedKey, parseCookedSeed, type CookedSeed } from "./cooked";

/**
 * Cooked, then post or split (cookpool-community CM-9): the writes and the
 * device memory behind Cooked!, Split with a group and Home's reminder.
 *
 * - **Split** is CM-8's `splitDish` (claims), then the eaters' shares — the
 *   same two writes a dish cooked into the group made. It moves no money
 *   (that waits for finalize) and has no reversal route, so it confirms when
 *   the server answers, with no Undo; the dish's answer goes into its cache.
 * - **Dismiss** is instant with Undo (SM-5): the card leaves Home at once,
 *   and Undo restores it (`restoreSplitReminder`).
 */

/** Finish leaves the session's time and steps for Cooked! (this tab only): the dish read doesn't carry them. */
export function rememberCookedSeed(dishId: string, seed: CookedSeed): void {
  if (seed.minutes === null && seed.steps === null) return;
  try {
    window.sessionStorage.setItem(cookedSeedKey(dishId), JSON.stringify(seed));
  } catch {
    // Private mode: Cooked! shows what the dish read has.
  }
}

/** What Finish left for this dish, read once. */
export function useCookedSeed(dishId: string): CookedSeed {
  const [seed] = React.useState<CookedSeed>(() => {
    if (typeof window === "undefined") return parseCookedSeed(null);
    try {
      return parseCookedSeed(window.sessionStorage.getItem(cookedSeedKey(dishId)));
    } catch {
      return parseCookedSeed(null);
    }
  });
  return seed;
}
