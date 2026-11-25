import { createContext, useContext } from "react";
import { useParams, usePathname } from "next/navigation";
import { pathParam } from "./static-pages.mjs";

/**
 * The value of a dynamic segment of the page being shown (Cookpool SM-2), as
 * the address spells it. The kitchen's dynamic pages are files prerendered
 * once, for the placeholder `_` (src/lib/static-pages.mjs), so `useParams()`
 * says `_` there: the value is read from the address instead. A page the
 * Worker rendered gives the same answer either way.
 */
export function usePathParam(pattern: string, name: string): string {
  const override = useContext(PathOverride);
  const real = usePathname();
  const pathname = override ?? real;
  const params = useParams<Record<string, string | string[]>>();
  if (override !== null) return pathParam(pattern, name, override) ?? "";
  const fromPath = pathParam(pattern, name, pathname);
  if (fromPath !== undefined) return fromPath;
  const value = params?.[name];
  return typeof value === "string" ? value : "";
}

/**
 * cookpool-desktop DK-10: a page shown in a two-pane screen's pane reads its
 * dynamic segment from the address it stands for, not the list's address.
 * Below 1024px nothing provides it, so every page reads the real address.
 */
export const PathOverride = createContext<string | null>(null);
