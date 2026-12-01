/**
 * The getting-in screens (Cookpool PK-3, SX-3): the words and rules of Sign in
 * and Can't sign in?, after the canvas row "Getting in". Since SX-3 there is
 * one way in, Continue with SplitEco: no email, code, Google or passkey.
 * Pure, so it is unit-testable; `app/login/page.tsx` and
 * `app/login/help/page.tsx` wire it.
 */

import type { JoinPreviewPublic } from "@saas/contracts/membership";
import { loginPathFor } from "@/lib/safe-next";
import { DEFAULT_HEADLINE, SPLITECO_BUTTON, looksLikeEmail, startHeadline } from "./sign-in";

// ── Copy ───────────────────────────────────────────────────────────

export const WELCOME_HEADLINE = DEFAULT_HEADLINE;
export const SIGN_IN_TITLE = "Sign in";
export const CANT_SIGN_IN = "Can't sign in?";
export const HELP_PATH = "/login/help";
/** The desktop panel's line under the chips (`WebAuth`). */
export const PANEL_LINE = "Shared pantries, dishes split by portion, and the fewest payments to settle up.";
export const PANEL_FOOTER = "Flatmates, hostels, lunch clubs, families.";
/** The panel's three chips: a pantry, a dish, a balance. */
export const PANEL_CHIPS = ["Milk · Anu paid", "Dal for 4 · ₹38 each", "You're square"] as const;

/** The green panel's headline: who you are joining from a join link, else the pitch. */
export function heroTitle(preview: JoinPreviewPublic | null): string {
  return preview ? startHeadline(preview) : WELCOME_HEADLINE;
}

// ── Can't sign in? ─────────────────────────────────────────────────

export const HELP_TITLE = "Can't sign in?";
export const HELP_SUBTITLE = "Cookpool signs you in with your SplitEco account. Pick what's happening and we'll get you back in.";
export const HELP_SAFETY =
  "Cookpool never asks for a password. You type your password only on SplitEco's own sign-in page.";

/**
 * Can't sign in?'s Privacy and terms section (RV-18): where Sign in's Terms
 * and Privacy notice links and You's "Privacy and terms" row land. Cookpool
 * has no published Terms or Privacy notice yet, so it says what the app keeps
 * and says so plainly.
 */
export const PRIVACY_TITLE = "Privacy and terms";
export const PRIVACY_LINES = [
  "Cookpool keeps your email, the name your groups see, and what you add to your groups and pantries.",
  "Your groups see what you share with them. Community shows only what you post there.",
  "The full Terms and Privacy notice aren't published yet.",
] as const;

export type HelpAction = "sign_in" | "write" | "spliteco";

export interface HelpItem {
  id: "cancelled" | "lost" | "which";
  question: string;
  tips: string[];
  cta: string;
  action: HelpAction;
  primary: boolean;
}

/** The problems a SplitEco sign-in can have. Nothing here depends on whether an address has an account. */
export function helpItems(opts: {
  splitEcoOffered: boolean;
  /** The console's support address (`supportEmail`); without one, "Write to us" becomes "Back to sign in". */
  supportEmail?: string | null | undefined;
}): HelpItem[] {
  const canWrite = looksLikeEmail(opts.supportEmail ?? "");
  const again: Pick<HelpItem, "cta" | "action"> = opts.splitEcoOffered
    ? { cta: SPLITECO_BUTTON, action: "spliteco" }
    : { cta: "Back to sign in", action: "sign_in" };
  return [
    {
      id: "cancelled",
      question: "Sign-in didn't finish",
      tips: [
        "Try again: SplitEco opens, you sign in there, and you come straight back.",
        "If SplitEco asks whether Cookpool may see your name and email, say yes. Cookpool needs both.",
      ],
      ...again,
      primary: true,
    },
    {
      id: "which",
      question: "I'm not sure which account I used",
      tips: [
        "Cookpool uses the email on your SplitEco account. Ask someone in your group which address they invited.",
        "A SplitEco account with a new email makes a new, empty Cookpool account, so check first.",
      ],
      ...again,
      primary: false,
    },
    {
      id: "lost",
      question: "I can't get into my SplitEco account",
      tips: [
        "Use SplitEco's own account recovery on its sign-in page.",
        ...(canWrite ? ["Still stuck? Write to us. We'll check with someone in your group before moving anything."] : []),
        "Your groups, kitchen and balances stay as they are meanwhile.",
      ],
      ...(canWrite ? { cta: "Write to us", action: "write" as const } : { cta: "Back to sign in", action: "sign_in" as const }),
      primary: false,
    },
  ];
}

/** Can't sign in?'s address, carrying the sign-in's safe `next` there and back. */
export function helpPathFor(rawNext: string | null | undefined): string {
  const login = loginPathFor(rawNext);
  const q = login.indexOf("?");
  return q < 0 ? HELP_PATH : `${HELP_PATH}${login.slice(q)}`;
}

/** Privacy and terms' "Write to us": null without a contact address; nothing about the person in it. */
export function privacyMailHref(contactEmail: string): string | null {
  return looksLikeEmail(contactEmail) ? `mailto:${contactEmail}?subject=${encodeURIComponent("Cookpool privacy and terms")}` : null;
}

/** "Write to us": a mail to the console's contact address, nothing about the person in it. */
export function writeToUsHref(contactEmail: string): string {
  return `mailto:${contactEmail}?subject=${encodeURIComponent("Can't sign in to Cookpool")}`;
}
