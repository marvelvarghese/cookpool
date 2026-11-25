"use client";

import * as React from "react";

/**
 * Installed on an iPhone, the app can launch with its viewport measured short of the home
 * indicator: everything pinned to the bottom (the tab bar, the +) sits that much too high, over
 * a band of nothing, until the first scroll. A one-pixel scroll and back after launch, and again
 * when the app comes back to the front, makes WebKit measure again. Only in the installed app.
 */
export function useLaunchViewport(): void {
  React.useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!installed) return;
    const nudge = () =>
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        window.scrollTo(window.scrollX, y + 1);
        window.scrollTo(window.scrollX, y);
      });
    nudge();
    const timer = window.setTimeout(nudge, 350);
    const onShow = () => {
      if (document.visibilityState === "visible") nudge();
    };
    window.addEventListener("pageshow", nudge);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", nudge);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
}
