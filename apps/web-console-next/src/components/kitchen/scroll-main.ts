import { KITCHEN_MAIN_ID } from "./tab-preview";

/**
 * Scroll helpers for the steady kitchen frame (cookpool-steady SF-2).
 * Dependency-free (no React, no hooks) so `transition-ui.tsx` and
 * unit tests can import them without adding to the shared JS chunk.
 */

/** Whether `el` is configured as an internal vertical scroll container. */
export function isVerticalScroller(el: Element): boolean {
  if (typeof getComputedStyle !== "function") return false;
  const oy = getComputedStyle(el).overflowY;
  return oy === "auto" || oy === "scroll";
}

/** Scroll the active kitchen scroll container (`#kitchen-main` in the new frame, else `window`) to `top`. */
export function scrollKitchenMain(top = 0): void {
  if (typeof document === "undefined") return;
  const main = document.getElementById(KITCHEN_MAIN_ID);
  if (main && isVerticalScroller(main)) {
    main.scrollTo({ top });
    return;
  }
  if (typeof window !== "undefined") window.scrollTo({ top });
}

/** Current scroll offset of the active kitchen scroll container (`#kitchen-main` when scrollable, else `window`). */
export function kitchenMainScrollTop(): number {
  if (typeof document === "undefined") return 0;
  const main = document.getElementById(KITCHEN_MAIN_ID);
  if (main && isVerticalScroller(main)) return main.scrollTop;
  return document.scrollingElement?.scrollTop ?? (typeof window !== "undefined" ? window.scrollY : 0);
}
