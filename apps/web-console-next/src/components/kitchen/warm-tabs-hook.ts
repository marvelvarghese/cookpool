"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session";
import { newFrame } from "@/lib/features";

/** How long after the first screen the warm-up waits for the phone to be idle. */
export const WARM_AFTER_MS = 1200;

/**
 * cookpool-native NV-4: warm the four tabs once per session, after the first
 * screen, when the phone is idle (new frame only). NV-5: the warm-up itself
 * (warm-tabs.ts, which imports every tab's data module) is its own chunk,
 * loaded only then, so the kitchen layout does not carry it.
 */
export function useWarmTabs(ready: boolean): void {
  const { client, token } = useSession();
  const qc = useQueryClient();
  React.useEffect(() => {
    if (!ready || !token || !newFrame()) return;
    let stop: (() => void) | null = null;
    let live = true;
    const start = () =>
      void import("./warm-tabs").then((m) => {
        if (live) stop = m.startWarmTabs(qc, client);
      });
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const timer = setTimeout(() => (idle ? idle(start, { timeout: 2000 }) : start()), WARM_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
      stop?.();
    };
  }, [ready, token, client, qc]);
}
