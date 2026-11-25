"use client";

import * as React from "react";
import { ALL_VIEW, KITCHEN_VIEW_KEY } from "./kitchen-staples";

/**
 * The device's kept choice of kitchen (RV-21), "all" until one is picked.
 * Shared by Kitchen's title switcher and Home's (cookpool-canvas CV-4), so
 * picking on one is what the other shows.
 */
export function useKitchenView(): [string, (next: string) => void] {
  const [value, setValue] = React.useState<string>(ALL_VIEW);
  React.useEffect(() => {
    try {
      const kept = window.localStorage.getItem(KITCHEN_VIEW_KEY);
      if (kept) setValue(kept);
    } catch {
      // Storage blocked: All.
    }
  }, []);
  const keep = React.useCallback((next: string) => {
    setValue(next);
    try {
      window.localStorage.setItem(KITCHEN_VIEW_KEY, next);
    } catch {
      // Storage blocked: kept for this visit only.
    }
  }, []);
  return [value, keep];
}
