/**
 * You (Cookpool SI-6, design §7, the `Account` artboard): your initials, name
 * and email; "Change your name"; "How you sign in"; "Sign out of this phone".
 * Pure (no React, no SDK) so it is unit-testable; `app/(kitchen)/you/page.tsx`
 * renders it. The name rules are the Name step's (`sign-in.ts`), so a name is
 * cleaned the same way wherever it is chosen.
 */

import { qk } from "@/lib/query-keys";
import { cleanDisplayName } from "./display-name";
import { nameInitials } from "./members";

export const YOU_TITLE = "You";
export const CHANGE_NAME = "Change your name";
export const HOW_YOU_SIGN_IN = "How you sign in";
/** Below 900px (the artboard); "this device" from 900px, where it is rarely a phone. */
export const SIGN_OUT_PHONE = "Sign out of this phone";
export const SIGN_OUT_DEVICE = "Sign out of this device";
export const LAST_USED = "Last used";

interface Person {
  email: string;
  displayName: string | null;
}

/**
 * The name your groups see: the one you chose, else the part of your email
 * before the @ — CP-9's fallback, the same one kitchen-worker gives everyone
 * else — so You never shows a name nobody else sees.
 */
export function shownName(user: Person): string {
  return cleanDisplayName(user.displayName) || (user.email.split("@")[0] ?? "").trim() || user.email;
}

/** Your avatar's initials, from the name your groups see ("Rahul Varghese" → "RV", "anu" → "A"). */
export function personInitials(user: Person): string {
  return nameInitials(shownName(user));
}

/**
 * The name to save from the edit field, or null when there is nothing to
 * save: empty (a name cannot be taken away here, only changed) or the same
 * as now.
 */
export function nameToSave(current: string | null, draft: string): string | null {
  const next = cleanDisplayName(draft);
  if (next === "" || next === cleanDisplayName(current)) return null;
  return next;
}

export type SignInWay = "spliteco";

export interface SignInRow {
  way: SignInWay;
  label: string;
  /** This device's last sign-in was this way. */
  lastUsed: boolean;
}

/**
 * "How you sign in" (SX-3): SplitEco is the one way in, with the account's
 * email. "Last used" never shows: there is no choice (SM-15).
 */
export function signInRows(email: string): SignInRow[] {
  return [{ way: "spliteco", label: `SplitEco · ${email}`, lastUsed: false }];
}

/**
 * The reads to refresh after a rename (besides the profile itself, which is
 * written in place): everything that carries people's names (CP-9) — your
 * balances, the people and person views and the inbox (`kitchenMe`), and
 * every group's member list.
 */
export const NAME_READS = [qk.kitchenMe(), qk.kitchenMembersAll()] as const;

// ── You in the new frame (cookpool-canvas CV-13, `the KS profile (ks/profile-ui.tsx)`) ─────

/** You's sign-out, in the new frame: quiet red text, the words the board uses. */
export const SIGN_OUT = "Sign out";
/** Push notifications: You's row and, in the new frame, its page's title. */
export const PUSH_TITLE = "Push notifications";
/** Help: Can't sign in?'s page, and its Privacy and terms section. */
export const HELP_CENTRE = "Help centre";
export const PRIVACY_AND_TERMS = "Privacy and terms";
/** Both open the help page with You as its `next`, so its Back leads back here. */
export const HELP_CENTRE_HREF = "/login/help?next=%2Fyou";
export const PRIVACY_HREF = "/login/help?next=%2Fyou#privacy";
