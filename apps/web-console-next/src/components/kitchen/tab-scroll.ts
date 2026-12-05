/**
 * KS-12: every page keeps its own scroll, like a native app's tabs. The kitchen has one scroller
 * (the layout's), so without this a page opened where the last one was scrolled to.
 * `nextScrollTop` is the pure rule: back to where this path was left, else the top.
 */
export function nextScrollTop(saved: ReadonlyMap<string, number>, path: string): number {
  return saved.get(path) ?? 0;
}
