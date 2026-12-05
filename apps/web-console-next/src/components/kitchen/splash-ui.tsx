"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChefHat } from "lucide-react";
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
 * Full-screen Shared Kitchen splash (KS-14): the prototype's brand treatment —
 * the emerald rounded tile with the chef's hat, "Cookpool" in Plus Jakarta
 * Sans bold, a Manrope subline — on the KS canvas gradient (`.cookpool-canvas`,
 * dark in `ks-dark`). Static: no breathing, no scale; it only fades out
 * (opacity) when the app is ready. While a cold boot preloads the four tabs,
 * a thin emerald bar and a status line. Shared by `/` (entry redirect) and
 * `(kitchen)/layout.tsx` (hydration + IndexedDB restore + cold-boot preload).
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
      data-ks="splash"
      className={cn(
        "ks-root cookpool-canvas font-ks fixed inset-0 z-[70] flex flex-col items-center justify-center px-6 select-none",
        "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        "transition-opacity duration-[280ms] ease-out motion-reduce:transition-none",
        exiting ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <div className="flex flex-col items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-emerald-600 text-white shadow-[0_14px_32px_-10px_rgba(5,150,105,0.55)]"
        >
          <ChefHat className="h-9 w-9" strokeWidth={2} />
        </span>
        <div className="flex flex-col items-center gap-1">
          <span className="font-ks-display text-[28px] font-extrabold leading-none tracking-tight text-slate-900 ks-dark:text-white">
            Cookpool
          </span>
          <span className="text-xs font-medium text-slate-500 ks-dark:text-slate-400">Your shared kitchen</span>
        </div>
      </div>

      <div className="mt-10 flex h-10 w-44 flex-col items-center justify-start gap-2.5">
        {progress ? (
          <>
            <div aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-slate-200 ks-dark:bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-200 ease-out motion-reduce:transition-none"
                style={{ width: `${progress.barPercent}%` }}
              />
            </div>
            <p className="text-xs font-medium text-slate-500 ks-dark:text-slate-400">{progress.label}</p>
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
