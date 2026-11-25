import type { SplitOpen } from "../canvas/split";

/**
 * cookpool-desktop DK-10: which in-app screens a two-pane list opens beside
 * itself (a post, a person, a dish), from a link's href. Pure, for the tests.
 */
export type DeskKind = "post" | "person" | "dish";

const ROUTES: readonly { kind: DeskKind; re: RegExp; path: (id: string) => string }[] = [
  { kind: "post", re: /^\/p\/([^/?#]+)\/?$/, path: (id) => `/p/${encodeURIComponent(id)}` },
  { kind: "person", re: /^\/u\/([^/?#]+)\/?$/, path: (id) => `/u/${encodeURIComponent(id)}` },
  { kind: "dish", re: /^\/dishes\/([^/?#]+)\/?$/, path: (id) => `/dishes/${encodeURIComponent(id)}` },
];

/** `/p/pst_1` → { kind: "post", id: "pst_1" } when `post` is allowed; a query (a split, a list) or anything else → null. */
export function deskTargetOf(href: string, kinds: readonly DeskKind[]): SplitOpen | null {
  if (!href.startsWith("/") || href.includes("?") || href.includes("#")) return null;
  for (const r of ROUTES) {
    if (!kinds.includes(r.kind)) continue;
    const m = r.re.exec(href);
    if (m?.[1]) {
      try {
        return { kind: r.kind, id: decodeURIComponent(m[1]) };
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The address the opened screen stands for. */
export function deskTargetPath(open: SplitOpen): string | null {
  return ROUTES.find((r) => r.kind === open.kind)?.path(open.id) ?? null;
}
