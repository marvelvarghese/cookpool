/**
 * cookpool-desktop DK-4: what a two-pane screen has open, in the address.
 * `?open=<kind>:<id>` names it, so a link or a refresh lands on the same thing.
 * Pure, so the tests read it without a browser.
 */
export type SplitOpen = { kind: string; id: string };

/** `person:abc` → { kind: "person", id: "abc" }; anything else → null. */
export function parseSplitOpen(value: string | null | undefined, kinds?: readonly string[]): SplitOpen | null {
  if (!value) return null;
  const at = value.indexOf(":");
  if (at <= 0 || at === value.length - 1) return null;
  const kind = value.slice(0, at);
  if (kinds && !kinds.includes(kind)) return null;
  return { kind, id: value.slice(at + 1) };
}

/** The `?open=` value for what is open, or null when nothing is. */
export function splitOpenValue(open: SplitOpen | null): string | null {
  return open ? `${open.kind}:${open.id}` : null;
}

/** The same address with `?open=` set to `value`, or taken off when null; the rest of the query and the hash are kept. */
export function withSplitOpen(href: string, value: string | null): string {
  const url = new URL(href, "http://x");
  if (value) url.searchParams.set("open", value);
  else url.searchParams.delete("open");
  const q = url.searchParams.toString();
  return `${url.pathname}${q ? `?${q}` : ""}${url.hash}`;
}
