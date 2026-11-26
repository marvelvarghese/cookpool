"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/cn";
import { isOffline } from "@/lib/connection";
import { prefersReducedMotion } from "@/lib/gestures";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";
import { loadProfile } from "./data";
import {
  SPLASH_CAP_MS,
  SPLASH_EXIT_MS,
  runSplashTasks,
  shouldHoldSplashForPreload,
  splashProgress,
  type SplashPhase,
  type SplashProgress,
} from "./splash";

/** Tracks which auth token has already completed boot in this tab. */
let preloadedToken: string | null = null;

/** Test helper: clear the in-memory preloaded marker. */
export function resetSplashPreload(): void {
  preloadedToken = null;
}

/**
 * Full-screen Tamarind splash surface: centered canvas pot icon (precached
 * `/icons/icon.svg`, matching `#274`'s light/dark iOS launch PNGs), wordmark,
 * and an optional calm progress bar + status line while a cold boot preloads
 * the four tabs. Shared by `/` (entry redirect) and `(kitchen)/layout.tsx`
 * (hydration + IndexedDB restore + cold-boot preload).
 */
export function SplashSurface({
  progress,
  exiting = false,
}: {
  progress?: SplashProgress | null;
  exiting?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      data-cookpool-splash={exiting ? "exiting" : "loading"}
      className={cn(
        "fixed inset-0 z-[70] flex flex-col items-center justify-center bg-background px-6 text-foreground select-none",
        "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        "transition-[opacity,transform] duration-[280ms] ease-out motion-reduce:transition-none",
        exiting ? "pointer-events-none scale-[1.015] opacity-0" : "opacity-100",
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <img
          src="/icons/icon.svg"
          alt=""
          aria-hidden="true"
          width={88}
          height={88}
          className={cn(
            "h-[88px] w-[88px] rounded-[22px] shadow-[0_12px_32px_hsl(var(--primary)/0.22)]",
            !exiting && "motion-safe:animate-[cp-splash-breathe_2.2s_ease-in-out_infinite]",
          )}
        />
        <span className="text-[26px] font-medium tracking-[-0.025em] text-foreground">cookpool</span>
      </div>

      <div className="mt-10 flex h-10 w-44 flex-col items-center justify-start gap-2.5">
        {progress ? (
          <>
            <div aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-cp-line">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
                style={{ width: `${progress.barPercent}%` }}
              />
            </div>
            <p className="text-[13px] font-normal text-muted-foreground">{progress.label}</p>
          </>
        ) : (
          <span className="sr-only">Loading Cookpool…</span>
        )}
      </div>
    </div>
  );
}

/**
 * Startup splash coordinator for `(kitchen)/layout.tsx`:
 * - While `!ready` (pre-hydration or waiting on NV-4's IndexedDB restore):
 *   renders the calm brand surface with no gray skeleton boxes.
 * - On prod (`ready && !frameNew`): dismisses immediately.
 * - On a warm launch (`ready && frameNew && hadSaved`): IndexedDB already
 *   populated the query cache, so the splash fades straight out with zero
 *   network wait while NV-4's idle warm-up refreshes quietly.
 * - On a cold launch (`ready && frameNew && !hadSaved`): lazy-loads
 *   `warm-tabs.ts` (keeping the layout chunk within NV-5's JS budget) and runs
 *   profile + all four tabs' `warmReads` in parallel (capped at `SPLASH_CAP_MS`)
 *   before fading out smoothly.
 */
export function KitchenSplash({
  ready,
  frameNew,
  hadSaved,
}: {
  ready: boolean;
  frameNew: boolean;
  hadSaved: boolean;
}) {
  const { client, token } = useSession();
  const qc = useQueryClient();
  const [phase, setPhase] = React.useState<SplashPhase>(() => (token && preloadedToken === token ? "done" : "loading"));
  const [doneCount, setDoneCount] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    if (!token) {
      preloadedToken = null;
      setPhase("loading");
      setDoneCount(0);
      setTotalCount(0);
    }
  }, [token]);

  React.useEffect(() => {
    if (!ready) return;
    if (!frameNew || !token || preloadedToken === token) {
      setPhase("done");
      return;
    }

    const controller = new AbortController();
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (controller.signal.aborted) return;
      preloadedToken = token;
      const exitMs = prefersReducedMotion() ? 0 : SPLASH_EXIT_MS;
      if (exitMs === 0) {
        setPhase("done");
        return;
      }
      setPhase("exiting");
      exitTimer = setTimeout(() => setPhase("done"), exitMs);
    };

    if (!shouldHoldSplashForPreload({ isNewFrame: frameNew, token, loadedToken: preloadedToken, hadSaved })) {
      // Warm boot: NV-4 IndexedDB already restored this account's saved data.
      finish();
      return () => {
        controller.abort();
        if (exitTimer !== null) clearTimeout(exitTimer);
      };
    }

    // Cold boot: lazy-load `warm-tabs.ts` (NV-5 bundle budget) and run every tab's reads in parallel.
    setPhase("loading");
    setDoneCount(0);
    setOffline(isOffline());

    void import("./warm-tabs")
      .then(({ warmReads }) => {
        if (controller.signal.aborted) return;
        const reads = warmReads(client);
        const tasks: (() => Promise<unknown>)[] = [
          () =>
            qc.prefetchQuery({
              queryKey: qk.profile(),
              retry: 0,
              queryFn: async () => {
                const r = await loadProfile(client);
                if (!r.ok) throw r.error;
                return r.data;
              },
            }),
          ...reads.map((read) => () => read.run(qc)),
        ];
        setTotalCount(tasks.length);
        return runSplashTasks(tasks, {
          capMs: SPLASH_CAP_MS,
          signal: controller.signal,
          onProgress: (completed, total) => {
            if (!controller.signal.aborted) {
              setDoneCount(completed);
              setTotalCount(total);
            }
          },
        }).then((result) => {
          if (result.aborted) return;
          setDoneCount(result.total);
          finish();
        });
      })
      .catch(() => finish());

    return () => {
      controller.abort();
      if (exitTimer !== null) clearTimeout(exitTimer);
    };
  }, [ready, frameNew, hadSaved, client, qc, token]);

  if (!ready) return <SplashSurface />;
  if (!frameNew || phase === "done") return null;

  const progress = totalCount > 0 ? splashProgress(doneCount, totalCount, { offline }) : null;
  return <SplashSurface progress={progress} exiting={phase === "exiting"} />;
}
