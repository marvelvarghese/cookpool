/**
 * The profile's cooking card (cookpool-canvas CV-13, drawn by the KS profile since KS-15): the
 * week's bars and a cook's line. Pure, so it is unit-testable.
 */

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
