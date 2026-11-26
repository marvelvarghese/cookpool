import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import {
  SPLASH_CAP_MS,
  SPLASH_EXIT_MS,
  runSplashTasks,
  shouldHoldSplashForPreload,
  splashProgress,
} from "@web-console-next/components/kitchen/splash";

const APP = `${cwd()}/../../apps/web-console-next`;
const read = (rel: string) => readFileSync(`${APP}/${rel}`, "utf8");

describe("Cookpool startup splash: pure rules", () => {
  it("maps completion counts to clamped bar percentages and calm status lines", () => {
    expect(splashProgress(0, 14)).toEqual({
      completed: 0,
      total: 14,
      ratio: 0,
      barPercent: 12,
      label: "Setting the table…",
    });
    expect(splashProgress(6, 14)).toMatchObject({
      completed: 6,
      total: 14,
      barPercent: 43,
      label: "Stocking your kitchen…",
    });
    expect(splashProgress(11, 14)).toMatchObject({
      completed: 11,
      total: 14,
      barPercent: 79,
      label: "Checking balances…",
    });
    expect(splashProgress(14, 14)).toEqual({
      completed: 14,
      total: 14,
      ratio: 1,
      barPercent: 100,
      label: "Ready",
    });
    expect(splashProgress(-3, 10).completed).toBe(0);
    expect(splashProgress(99, 10)).toMatchObject({ completed: 10, barPercent: 100, label: "Ready" });
    expect(splashProgress(0, 0)).toMatchObject({ ratio: 1, barPercent: 100, label: "Ready" });
  });

  it("uses the offline message whenever the device is offline", () => {
    expect(splashProgress(0, 14, { offline: true }).label).toBe("Opening your last view…");
    expect(splashProgress(14, 14, { offline: true }).label).toBe("Opening your last view…");
  });

  it("holds for preload only in the new frame on a cold boot, once per active token", () => {
    // Cold boot (no NV-4 saved data) → hold for preload
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: "tok_1", loadedToken: null, hadSaved: false })).toBe(true);
    // Warm boot (NV-4 IndexedDB restored data) → reveal immediately without network wait
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: "tok_1", loadedToken: null, hadSaved: true })).toBe(false);
    // Already completed for this token → never replay
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: "tok_1", loadedToken: "tok_1", hadSaved: false })).toBe(false);
    // New account token → run again on cold boot
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: "tok_2", loadedToken: "tok_1", hadSaved: false })).toBe(true);
    // Prod frame or signed out → never hold
    expect(shouldHoldSplashForPreload({ isNewFrame: false, token: "tok_1", loadedToken: null, hadSaved: false })).toBe(false);
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: null, loadedToken: null, hadSaved: false })).toBe(false);
    expect(shouldHoldSplashForPreload({ isNewFrame: true, token: "", loadedToken: null, hadSaved: false })).toBe(false);
  });
});

describe("Cookpool startup splash: parallel preload runner", () => {
  it("runs all tasks in parallel and reports progress until every task settles", async () => {
    const steps: number[] = [];
    let active = 0;
    let peak = 0;
    const makeTask = (delayMs: number) => () =>
      new Promise<void>((resolve) => {
        active += 1;
        peak = Math.max(peak, active);
        setTimeout(() => {
          active -= 1;
          resolve();
        }, delayMs);
      });

    const result = await runSplashTasks([makeTask(15), makeTask(5), makeTask(10)], {
      capMs: 1_000,
      onProgress: (done) => steps.push(done),
    });

    expect(peak).toBe(3);
    expect(steps).toEqual([1, 2, 3]);
    expect(result).toEqual({ completed: 3, total: 3, timedOut: false, aborted: false });
  });

  it("never rejects when individual reads fail or throw synchronously", async () => {
    const steps: number[] = [];
    const result = await runSplashTasks(
      [
        () => Promise.resolve("ok"),
        () => Promise.reject(new Error("boom")),
        () => {
          throw new Error("sync boom");
        },
      ],
      { capMs: 1_000, onProgress: (done) => steps.push(done) },
    );

    expect(steps).toEqual([1, 2, 3]);
    expect(result).toEqual({ completed: 3, total: 3, timedOut: false, aborted: false });
  });

  it("honours the safety cap when a slow task hangs", async () => {
    const never = () => new Promise<void>(() => {});
    const fast = () => Promise.resolve("done");
    const steps: number[] = [];

    const result = await runSplashTasks([fast, never], {
      capMs: 30,
      onProgress: (done) => steps.push(done),
    });

    expect(steps).toEqual([1]);
    expect(result).toEqual({ completed: 1, total: 2, timedOut: true, aborted: false });
  });

  it("stops immediately when aborted and handles empty lists", async () => {
    const controller = new AbortController();
    const steps: number[] = [];
    let release!: () => void;
    const pending = () =>
      new Promise<void>((resolve) => {
        release = resolve;
      });

    const promise = runSplashTasks([pending], {
      capMs: 1_000,
      signal: controller.signal,
      onProgress: (done) => steps.push(done),
    });
    controller.abort();
    const aborted = await promise;
    release();
    await Promise.resolve();

    expect(aborted).toEqual({ completed: 0, total: 1, timedOut: false, aborted: true });
    expect(steps).toEqual([]);

    const empty = await runSplashTasks([], { capMs: 1_000 });
    expect(empty).toEqual({ completed: 0, total: 0, timedOut: false, aborted: false });
  });

  it("keeps sensible default timing constants", () => {
    expect(SPLASH_CAP_MS).toBe(3_000);
    expect(SPLASH_EXIT_MS).toBe(280);
  });
});

describe("Cookpool startup splash: NV-4 / NV-5 wiring", () => {
  it("mounts KitchenSplash in the kitchen layout with NV-4 restored/hadSaved and removes the old skeleton", () => {
    const layout = read("src/app/(kitchen)/layout.tsx");
    expect(layout).toContain("const hadSaved = useHadSavedData();");
    expect(layout).toContain("<KitchenSplash ready={ready} frameNew={frameNew} hadSaved={hadSaved} />");
    expect(layout).not.toContain("KitchenSkeleton");
  });

  it("paints the Tamarind splash surface on the root entry route instead of bare text", () => {
    const entry = read("src/app/page.tsx");
    expect(entry).toContain("<SplashSurface />");
    expect(entry).not.toMatch(/>\s*Loading…\s*</);
  });

  it("matches #274's cream splash ground in themeColor and reuses the precached /icons/icon.svg", () => {
    const rootLayout = read("src/app/layout.tsx");
    expect(rootLayout).toContain('color: "#FBF6F0"');
    expect(rootLayout).toContain('color: "#000000"');
    const ui = read("src/components/kitchen/splash-ui.tsx");
    expect(ui).toContain('src="/icons/icon.svg"');
  });

  it("lazy-loads warm-tabs.ts on cold boot (NV-5 bundle budget) and respects reduced motion", () => {
    const ui = read("src/components/kitchen/splash-ui.tsx");
    expect(ui).toContain('import("./warm-tabs")');
    expect(ui).not.toMatch(/from\s+["']\.\/warm-tabs["']/);
    expect(ui).toContain("prefersReducedMotion()");
    expect(ui).toContain("SPLASH_CAP_MS");
    expect(ui).toContain("data-cookpool-splash");
  });

  it("exposes useHadSavedData from SavedData using restore()'s boolean result", () => {
    const saved = read("src/components/shell/saved-data.tsx");
    expect(saved).toContain("export function useHadSavedData()");
    expect(saved).toContain("const ok = await restore(qc, k, buster);");
    expect(saved).toContain("if (live) setHadSaved(ok);");
  });
});
