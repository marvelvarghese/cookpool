/**
 * You, the Main board's YOU (cookpool-canvas CV-13): its sheets, their titles
 * and heights, the words and the cooking card's bars. Pure, so it is
 * unit-testable; `canvas-you-ui.tsx` draws it.
 */

export const YOU_SHEETS = ["edit", "cooking", "appearance", "ai", "assistants", "blocked", "signout"] as const;
export type YouSheet = (typeof YOU_SHEETS)[number];

/** The board's `pTitle`, and the words of the sheets it has no title for. */
export const YOU_SHEET_TITLE: Record<YouSheet, string> = {
  edit: "Your public profile",
  cooking: "Your cooking",
  appearance: "Appearance",
  ai: "AI",
  assistants: "Assistants",
  blocked: "Blocked people",
  signout: "Sign out?",
};

/** The board's `kH`: Edit 86%, Blocked 42%, the rest 78%; the small ones fit their words. */
export const YOU_SHEET_HEIGHT: Record<YouSheet, string> = {
  edit: "86%",
  cooking: "78%",
  appearance: "34%",
  ai: "78%",
  assistants: "78%",
  blocked: "42%",
  signout: "34%",
};

export function youSheetFrom(v: string | null | undefined): YouSheet | null {
  return (YOU_SHEETS as readonly string[]).includes(v ?? "") ? (v as YouSheet) : null;
}

/** Where the old You pages land in the new frame: You with that sheet open. */
export function youSheetHref(sheet: YouSheet): string {
  return `/you?sheet=${sheet}`;
}

export const SIGN_OUT_BODY = "You can sign back in with SplitEco.";

/** The cooking card's eight bars: each week's share of the tallest, never under 8%, this week in the accent. */
export function weekBars(weeks: readonly number[]): { pct: number; now: boolean }[] {
  const top = Math.max(1, ...weeks);
  return weeks.map((n, i) => ({ pct: Math.max(8, Math.round((n / top) * 100)), now: i === weeks.length - 1 }));
}

/** A cook's line in Your cooking: "Yesterday · Flat 4B · 4 portions". */
export function cookLine(row: { when: string; where: string; portions: string }): string {
  const when = row.when ? row.when.charAt(0).toUpperCase() + row.when.slice(1) : "";
  return [when, row.where, row.portions].filter(Boolean).join(" · ");
}

/** The Blocked people row's value: the count, else "None". */
export function blockedValue(n: number | null): string | null {
  return n === null ? null : n ? String(n) : "None";
}
