"use client";

import * as React from "react";

/**
 * Installed on an iPhone, the app can launch with its window measured short of the screen (by
 * about the home indicator's strip): everything pinned to the bottom — the tab bar, the +, the
 * sheets — sits that much too high until iOS measures again. Home is shorter than the screen, so
 * a scroll can't make it re-measure. Instead: compare the window with the screen, and put the gap
 * in `--cp-launch-gap` on <html>; the bottom bars move down by it (globals.css, canvas.css). When
 * iOS corrects the window, the gap is 0 again. Installed only; capped so a strange reading can't
 * push a bar off the screen.
 */
export function launchGap(input: { innerHeight: number; screenW: number; screenH: number; portrait: boolean }): number {
  const expected = input.portrait ? Math.max(input.screenW, input.screenH) : Math.min(input.screenW, input.screenH);
  const gap = Math.round(expected - input.innerHeight);
  return gap > 0 && gap <= 80 ? gap : 0;
}

export function useLaunchViewport(): void {
  React.useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!installed) return;
    const root = document.documentElement;
    const measure = () => {
      const gap = launchGap({
        innerHeight: window.innerHeight,
        screenW: window.screen.width,
        screenH: window.screen.height,
        portrait: window.matchMedia("(orientation: portrait)").matches,
      });
      root.style.setProperty("--cp-launch-gap", `${gap}px`);
    };
    measure();
    const timers = [100, 400, 1200].map((ms) => window.setTimeout(measure, ms));
    const onShow = () => {
      if (document.visibilityState === "visible") measure();
    };
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
      document.removeEventListener("visibilitychange", onShow);
      root.style.removeProperty("--cp-launch-gap");
    };
  }, []);
}
