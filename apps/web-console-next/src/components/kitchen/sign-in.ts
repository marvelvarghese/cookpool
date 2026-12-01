/**
 * The sign-in page's model (Cookpool SI-5, SX-3): one way in, Continue with
 * SplitEco (an OIDC round trip through identity-worker), the join-link card,
 * where sign-in returns to, and the Name step after sign-in for a profile
 * with no name (SI-6). Pure (types and constants only) so it is
 * unit-testable; `app/login/page.tsx` wires it to the API.
 *
 * Email codes, Google and passkeys were removed in SX-3: SplitEco is the
 * only sign-in, and the browser contract is the old OAuth one
 * (`oauthStartUrl("spliteco", oauthReturnTo(...))`, back at `/auth/callback`
 * with `#token=…` or `#error=…`).
 */

import type { JoinPreviewPublic } from "@saas/contracts/membership";
import { nameStepPath, postLoginDestination, safeNextPath } from "@/lib/safe-next";
import { NAME_MAX, cleanDisplayName } from "./display-name";
import { normalizeJoinCode } from "./join-code";
import { nameInitials } from "./members";

// ── Copy ───────────────────────────────────────────────────────────

export const DEFAULT_HEADLINE = "Cook together. Pay for what you use.";
/** The form's title beside the desktop panel, which carries the pitch. */
export const DESKTOP_TITLE = "Sign in";
export const SIGNED_OUT_NOTICE = "You were signed out. Sign in to carry on.";
export const NETWORK_NOTICE = "Couldn't reach Cookpool. Check your connection and try again.";
export const GENERIC_NOTICE = "Something went wrong. Try again in a moment.";

// ── SplitEco, the one way in (SX-3) ────────────────────────────────

/** The OAuth provider id identity-worker lists and starts. */
export const SPLITECO_PROVIDER_ID = "spliteco";
export const SPLITECO_BUTTON = "Continue with SplitEco";
export const SPLITECO_BUSY = "Opening SplitEco…";
/** Under the button: one account for the SplitEco apps, new or returning. */
export const SPLITECO_HELPER = "Your SplitEco account signs you in. New here? The same button makes your Cookpool account.";
/** Shown when the API does not list SplitEco (not configured, or unreachable). */
export const SPLITECO_UNAVAILABLE_NOTICE = "Sign-in is unavailable right now. Try again in a moment.";

/** Whether the API lists SplitEco as a sign-in provider. */
export function offersSplitEco(providers: readonly { id: string }[] | null | undefined): boolean {
  return (providers ?? []).some((p) => p.id === SPLITECO_PROVIDER_ID);
}

/**
 * The Terms line. There are no /terms or /privacy pages yet, so on Sign in
 * "Terms" and "Privacy notice" link to the help page's Privacy and terms
 * section (RV-18, `termsHref`).
 */
export const TERMS_SENTENCE = "By continuing you agree to the Terms and the Privacy notice.";
/** The words before the first link, as Sign in draws `TERMS_SENTENCE`. */
export const TERMS_LEAD = "By continuing you agree to the ";
/** The id of the help page's Privacy and terms section. */
export const PRIVACY_SECTION_ID = "privacy";

/** Where Terms and Privacy notice go: the help page (with the sign-in's `next`), at its Privacy and terms section. */
export function termsHref(helpHref: string): string {
  return `${helpHref.split("#")[0]}#${PRIVACY_SECTION_ID}`;
}

/** A plausible address: something@something.tld, no spaces (the support address check). */
export function looksLikeEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

/** What `wrap()` hands back for a refused call (`ApiErrorBody`, with the HTTP status beside it). */
export interface ApiRefusal {
  code: string;
  reason?: string | undefined;
  details?: Record<string, unknown> | undefined;
}

export interface SignInNotice {
  /** `error` is an alert (red); `info` is a status line (amber); `success` is green. */
  tone: "error" | "info" | "success";
  text: string;
}

// ── The Name step (SI-6, design §7) ────────────────────────────────

export const NAME_EYEBROW = "Welcome to Cookpool";
export const NAME_TITLE = "What should your groups call you?";
export const NAME_LABEL = "Your name";
export const NAME_FOOTNOTE = "You can change it any time under You.";
/** "Do this later": offered once saving has failed, so the step can never trap anyone. */
export const NAME_LATER = "Do this later";
export const NAME_SAVE_FAILED_NOTICE = "Couldn't save your name. Try again, or do this later under You.";
/** The longest name the app asks for (the admin console's limit; identity-worker allows 120). */
export { NAME_MAX };
export { firstRunRedirect, needsName, type ProfileRead } from "./first-run-name";
import { needsName, type ProfileRead } from "./first-run-name";
export const NAME_INVALID_NOTICE = `That name can't be used. Keep it under ${NAME_MAX} characters.`;

/** A name as it will be saved: trimmed, runs of spaces made one, at most NAME_MAX characters. */
export { cleanDisplayName };

/**
 * The Name step's first guess, from the part of the email before the @
 * (design §7): a `+tag` dropped, dots and underscores read as spaces, each
 * word capitalised — "rahul.varghese+food@gmail.com" → "Rahul Varghese",
 * "anu@example.com" → "Anu". Nothing is saved until the person presses
 * Continue.
 */
export function namePrefill(email: string | null | undefined): string {
  const local = (email ?? "").trim().split("@")[0] ?? "";
  const base = local.split("+")[0] ?? "";
  const words = base
    .split(/[._\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase() + w.slice(1));
  return cleanDisplayName(words.join(" "));
}

/** The avatar beside the field, live as the person types: "Rahul Varghese" → "RV", "" → "?". */
export function liveInitials(draft: string): string {
  return nameInitials(cleanDisplayName(draft));
}

/** `It shows next to what you buy, use and cook, like "Rahul paid ₹60.00".` */
export function nameExample(draft: string): string {
  const first = cleanDisplayName(draft).split(" ")[0] || "You";
  return `It shows next to what you buy, use and cook, like "${first} paid ₹60.00".`;
}

/** "Continue", or "Join Flat 4B" when sign-in came from a join link whose group was found. */
export function nameStepAction(preview: JoinPreviewPublic | null): string {
  return preview ? `Join ${preview.groupName}` : "Continue";
}





/**
 * After SplitEco's callback has the token: the Name step when the profile has
 * no name, else `next`. SplitEco normally brings a name, but an account
 * made before SX-3 keeps its own (maybe empty) name, so it is read, not
 * assumed. A read that fails goes on to `next`: never a
 * trap.
 */
export function afterOAuthPath(read: ProfileRead, rawNext: string | null | undefined): string {
  return read.ok && needsName(read.user) ? nameStepPath(rawNext) : postLoginDestination(rawNext);
}

/** What `/login?step=name` does once it has read the profile. */
export type NameCheck =
  | { kind: "ask"; userId: string; email: string }
  /** Named already, or the read failed: go on to `next` — the step never traps. */
  | { kind: "go" }
  /** The token is no longer accepted: sign in again. */
  | { kind: "signed_out" };

export function nameCheck(read: ProfileRead): NameCheck {
  if (read.ok) return needsName(read.user) ? { kind: "ask", userId: read.user.id, email: read.user.email } : { kind: "go" };
  return read.status === 401 ? { kind: "signed_out" } : { kind: "go" };
}


/** Why `PATCH /v1/auth/profile` did not save, in the page's words. */
export type SaveNameOutcome = { kind: "signed_out" } | { kind: "refused"; notice: SignInNotice };

export function saveNameOutcome(refusal: ApiRefusal, status: number): SaveNameOutcome {
  if (status === 401 || refusal.code === "unauthenticated") return { kind: "signed_out" };
  if (status === 400 || refusal.code === "validation_failed") {
    return { kind: "refused", notice: { tone: "error", text: NAME_INVALID_NOTICE } };
  }
  if (status === 0 || refusal.code === "network_error") return { kind: "refused", notice: { tone: "error", text: NETWORK_NOTICE } };
  return { kind: "refused", notice: { tone: "error", text: NAME_SAVE_FAILED_NOTICE } };
}

// ── The step machine ───────────────────────────────────────────────

export interface SignInState {
  /** `name` (SI-6): signed in, choosing the name their groups see. */
  step: "start" | "name";
  /** The email of the account on the Name step (its prefill). */
  email: string;
  notice: SignInNotice | null;
  /** The Name step's field (SI-6). */
  name: string;
  /** Saving the name failed at least once, so "Do this later" is offered. */
  nameSaveFailed: boolean;
  busy: "save" | null;
}

export const INITIAL_SIGN_IN: SignInState = {
  step: "start",
  email: "",
  notice: null,
  name: "",
  nameSaveFailed: false,
  busy: null,
};

export type SignInEvent =
  | { type: "busy"; busy: "save" }
  /** Signed in, and the profile has no name (SI-6): the Name step, prefilled from `email` unless a `name` is given. */
  | { type: "ask_name"; email: string; name?: string }
  /** The Name step's field. */
  | { type: "name"; value: string }
  /** The name was not saved; say why and offer "Do this later". */
  | { type: "name_refused"; notice: SignInNotice }
  /** Back to the start (the session ended on the Name step). */
  | { type: "back" };

export function signInReducer(state: SignInState, event: SignInEvent): SignInState {
  switch (event.type) {
    case "busy":
      return { ...state, busy: event.busy, notice: null };
    case "back":
      return INITIAL_SIGN_IN;
    case "ask_name":
      return {
        ...INITIAL_SIGN_IN,
        step: "name",
        email: event.email,
        name: event.name !== undefined ? cleanDisplayName(event.name) : namePrefill(event.email),
      };
    case "name":
      return { ...state, name: [...event.value].slice(0, NAME_MAX).join(""), notice: null };
    case "name_refused":
      return { ...state, notice: event.notice, nameSaveFailed: true, busy: null };
  }
}

/** Whether Continue (or "Join Flat 4B") can save now: a name to save, and nothing in flight. */
export function canSaveName(state: SignInState): boolean {
  return state.step === "name" && state.busy === null && cleanDisplayName(state.name) !== "";
}

// ── Where sign-in goes, and the join link ──────────────────────────

/**
 * The join code when `next` is a join link (`/join/{code}`), else null. Only
 * a same-origin path counts (`safeNextPath`), and only the join page itself —
 * not `/groups/join/…` or anything else with "join" in it.
 */
export function joinCodeFromNext(rawNext: string | null | undefined): string | null {
  const next = safeNextPath(rawNext);
  if (!next) return null;
  const pathname = next.split(/[?#]/, 1)[0] ?? "";
  const match = /^\/join\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  let segment = match[1] ?? "";
  try {
    segment = decodeURIComponent(segment);
  } catch {
    return null;
  }
  return normalizeJoinCode(segment);
}

/**
 * SplitEco's `returnTo`: this console's `/auth/callback`, carrying a safe `next`
 * so the callback can return there even if the tab's storage did not survive
 * the round trip. identity-worker checks only the origin.
 */
export function oauthReturnTo(origin: string, rawNext: string | null | undefined): string {
  const base = `${origin.replace(/\/+$/, "")}/auth/callback`;
  const next = safeNextPath(rawNext);
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

export interface JoinCard {
  groupName: string;
  /** "Sign in to join Flat 4B"; on the Name step (SI-6) "You're joining Flat 4B". */
  title: string;
  /** "Anu invited you · 5 people are in", or null when there is nothing to say. */
  subtitle: string | null;
}

/**
 * The group card a join link shows above the form, from SI-4's signed-out
 * preview. `joining` (SI-6): the person has signed in and is on the Name
 * step, on their way into the group.
 */
export function joinCard(preview: JoinPreviewPublic, opts: { joining?: boolean } = {}): JoinCard {
  const parts: string[] = [];
  const inviter = preview.inviterFirstName?.trim();
  if (inviter) parts.push(`${inviter} invited you`);
  const n = Math.floor(preview.memberCount);
  if (n === 1) parts.push("1 person is in");
  else if (n > 1) parts.push(`${n} people are in`);
  return {
    groupName: preview.groupName,
    title: opts.joining ? `You're joining ${preview.groupName}` : `Sign in to join ${preview.groupName}`,
    subtitle: parts.length > 0 ? parts.join(" · ") : null,
  };
}

/**
 * The page's headline: the pitch, or — from a join link whose group was
 * found — who you are joining ("Sign in to join Anu and the others").
 */
export function startHeadline(preview: JoinPreviewPublic | null): string {
  if (!preview) return DEFAULT_HEADLINE;
  const inviter = preview.inviterFirstName?.trim();
  if (!inviter) return `Sign in to join ${preview.groupName}`;
  const others = Math.floor(preview.memberCount) - 1;
  if (others <= 0) return `Sign in to join ${inviter}`;
  if (others === 1) return `Sign in to join ${inviter} and one other`;
  return `Sign in to join ${inviter} and the others`;
}

/** The form's title beside the desktop panel: "Sign in", or the join headline. */
export function desktopTitle(preview: JoinPreviewPublic | null): string {
  return preview ? startHeadline(preview) : DESKTOP_TITLE;
}
