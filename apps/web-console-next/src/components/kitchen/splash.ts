/**
 * Cookpool's startup splash and cold-boot preloader: pure rules and async
 * coordinator. Dependency-free so every branch (progress, labels, timeout
 * cap, partial failures, abort, warm vs cold boot gating) is unit-testable.
 *
 * Works alongside cookpool-native NV-4 (`saved-data.tsx` + `warm-tabs.ts`):
 * - Warm launch (`hadSaved === true`): IndexedDB already restored this
 *   account's last-seen data before pages mount, so the splash hands off
 *   immediately without waiting on the network.
 * - Cold launch (`hadSaved === false` — first sign-in, cleared storage, or
 *   first launch after a new deploy): holds the Tamarind splash while
 *   preloading profile + all four tabs' `warmReads` in parallel (capped at
 *   `SPLASH_CAP_MS`), then fades cleanly into the populated app.
 */

/** Maximum time a cold-boot splash waits for network reads before revealing the app. */
export const SPLASH_CAP_MS = 3_000;

/** Exit fade duration (ms) once the splash hands off to the live screen. */
export const SPLASH_EXIT_MS = 280;

export type SplashPhase = "loading" | "exiting" | "done";

export interface SplashProgress {
  completed: number;
  total: number;
  /** 0..1 completion fraction. */
  ratio: number;
  /** Visual fill percentage for the progress bar (12..100). */
  barPercent: number;
  /** Short, calm status line shown beneath the progress bar. */
  label: string;
}

/** Compute the visual progress bar and calm status copy for the current boot step. */
export function splashProgress(
  completed: number,
  total: number,
  opts: { offline?: boolean } = {},
): SplashProgress {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeDone = Math.max(0, Math.min(safeTotal, Math.floor(completed)));
  const ratio = safeTotal === 0 ? 1 : safeDone / safeTotal;
  const barPercent = ratio >= 1 ? 100 : Math.round(Math.max(12, Math.min(100, ratio * 100)));
  let label: string;
  if (opts.offline) {
    label = "Opening your last view…";
  } else if (ratio >= 1) {
    label = "Ready";
  } else if (ratio < 0.35) {
    label = "Setting the table…";
  } else if (ratio < 0.7) {
    label = "Stocking your kitchen…";
  } else {
    label = "Checking balances…";
  }
  return { completed: safeDone, total: safeTotal, ratio, barPercent, label };
}

/**
 * Whether the splash should wait for the four-tab preload on this launch:
 * only in the new frame (`newFrame()`), on a cold boot (`!hadSaved`), once
 * per active auth token.
 */
export function shouldHoldSplashForPreload(opts: {
  isNewFrame: boolean;
  token: string | null;
  loadedToken: string | null;
  hadSaved: boolean;
}): boolean {
  return (
    opts.isNewFrame &&
    !opts.hadSaved &&
    opts.token !== null &&
    opts.token !== "" &&
    opts.loadedToken !== opts.token
  );
}

export interface SplashRunResult {
  completed: number;
  total: number;
  timedOut: boolean;
  aborted: boolean;
}

/**
 * Run every preload task in parallel and resolve once all settle, the safety
 * cap elapses, or `signal` aborts. Individual failures count as settled so a
 * single slow or unavailable endpoint never blocks the app.
 */
export function runSplashTasks(
  tasks: readonly (() => Promise<unknown>)[],
  opts: {
    capMs?: number;
    onProgress?: (completed: number, total: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<SplashRunResult> {
  const total = tasks.length;
  const capMs = opts.capMs ?? SPLASH_CAP_MS;
  const signal = opts.signal;

  if (signal?.aborted) {
    return Promise.resolve({ completed: 0, total, timedOut: false, aborted: true });
  }
  if (total === 0) {
    opts.onProgress?.(0, 0);
    return Promise.resolve({ completed: 0, total: 0, timedOut: false, aborted: false });
  }

  return new Promise<SplashRunResult>((resolve) => {
    let completed = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (timedOut: boolean, aborted: boolean) => {
      if (settled) return;
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      signal?.removeEventListener("abort", onAbort);
      resolve({ completed, total, timedOut, aborted });
    };

    const onAbort = () => finish(false, true);
    signal?.addEventListener("abort", onAbort, { once: true });

    if (capMs > 0) {
      timer = setTimeout(() => finish(true, false), capMs);
    }

    const markOne = () => {
      if (settled) return;
      completed += 1;
      opts.onProgress?.(completed, total);
      if (completed >= total) finish(false, false);
    };

    for (const run of tasks) {
      Promise.resolve()
        .then(() => run())
        .then(markOne, markOne);
    }
  });
}
