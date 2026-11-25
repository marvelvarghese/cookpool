/**
 * cookpool-native NV-2: what the harness measures in the page, and how it
 * slows Chrome down to a mid phone.
 *
 * Everything is measured by the page itself (an init script), so the same
 * numbers come out of WebKit and Chromium:
 * - frames: the gap between animation frames while the page runs. A gap over
 *   32 ms is a dropped frame you can see.
 * - taps: from a pointerdown to the next paint after it (the animation frame
 *   that follows, then a task: the usual "next paint" estimate).
 * - lcp / cls: from PerformanceObserver where the engine has them (Chromium).
 */
import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page, TestInfo } from "@playwright/test";

/** The storage key the app reads its session from (lib/session.tsx, app-config storagePrefix). */
export const TOKEN_KEY = "cookpool.next.token";
export const token = (): string | null => process.env.PHONE_TOKEN?.trim() || null;

const INIT = `(() => {
  if (window.__phone) return;
  const m = (window.__phone = { frames: [], taps: [], lcp: 0, cls: 0, skeleton: false });
  new MutationObserver(() => { if (!m.skeleton && document.querySelector('[class*="animate-shimmer"]')) m.skeleton = true; }).observe(document, { subtree: true, childList: true });
  let last = 0;
  const loop = (t) => { if (last) m.frames.push(t - last); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  addEventListener("pointerdown", () => {
    const t0 = performance.now();
    requestAnimationFrame(() => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => m.taps.push(performance.now() - t0);
      ch.port2.postMessage(0);
    });
  }, { capture: true, passive: true });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) m.cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {}
})();`;

/** A mid Android phone on 4G: 4x CPU, ~9 Mbps down, 150 ms RTT. Chromium only. */
export async function slowDown(page: Page, browserName: string): Promise<boolean> {
  if (browserName !== "chromium") return false;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (9 * 1024 * 1024) / 8,
    uploadThroughput: (1.5 * 1024 * 1024) / 8,
  });
  return true;
}

/** Install the probe, and the session when a token is given. */
export async function prepare(context: BrowserContext): Promise<void> {
  await context.addInitScript(INIT);
  const t = token();
  if (t) {
    await context.addInitScript(
      ([k, v]) => {
        try {
          if (!localStorage.getItem(k)) localStorage.setItem(k, v);
        } catch {
          /* storage blocked: the journey will land on /login and say so */
        }
      },
      [TOKEN_KEY, t] as const,
    );
  }
}

/** Forget what was measured so far on this document (start of a measured step). */
export async function reset(page: Page): Promise<void> {
  await page.evaluate(() => {
    const m = (window as unknown as { __phone?: { frames: number[]; taps: number[]; skeleton: boolean } }).__phone;
    if (m) {
      m.frames.length = 0;
      m.taps.length = 0;
      m.skeleton = !!document.querySelector('[class*="animate-shimmer"]');
    }
  });
}

/** True while a skeleton (components/ui/skeleton.tsx, the shimmer) is on screen. */
export const SKELETON = '[class*="animate-shimmer"]';

/**
 * Wait until the page shows data: the canvas page is up and no skeleton is
 * left. Returns ms since this document's navigation started.
 */
export async function dataPainted(page: Page, timeout = 30_000): Promise<number> {
  await page.locator('[data-cv="page"], main').first().waitFor({ state: "visible", timeout });
  await page.waitForFunction((sel) => !document.querySelector(sel), SKELETON, { timeout });
  return page.evaluate(() => performance.now());
}

export interface Measure {
  journey: string;
  phone: string;
  throttled: boolean;
  signedIn: boolean;
  /** Wall time of the measured step, ms. */
  ms: number;
  /** Launch → data painted, ms (launch journeys only). */
  paintedMs?: number;
  hadSkeleton?: boolean;
  frames: number;
  longestFrame: number;
  p95Frame: number;
  /** Frames over 32 ms: a hitch you can see. */
  dropped: number;
  taps: number;
  tapMax: number;
  tapP75: number;
  lcp: number | null;
  cls: number | null;
  note?: string;
}

const pct = (xs: number[], p: number): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
};
const r = (n: number): number => Math.round(n * 10) / 10;

/** Read the probe and write the result where the report finds it. */
export async function record(
  page: Page,
  info: TestInfo,
  base: Pick<Measure, "journey" | "throttled" | "ms"> & Partial<Measure>,
): Promise<Measure> {
  const raw = await page.evaluate(() => {
    const m = (window as unknown as { __phone?: { frames: number[]; taps: number[]; lcp: number; cls: number; skeleton: boolean } }).__phone;
    return m ? { frames: [...m.frames], taps: [...m.taps], lcp: m.lcp, cls: m.cls, skeleton: m.skeleton } : { frames: [], taps: [], lcp: 0, cls: 0, skeleton: false };
  });
  // The first frame after a navigation or a resume measures the stall that
  // came before the page ran, not motion; it is left out.
  const frames = raw.frames.slice(1);
  const out: Measure = {
    phone: info.project.name,
    signedIn: token() !== null,
    ...base,
    ms: r(base.ms),
    frames: frames.length,
    longestFrame: r(Math.max(0, ...frames)),
    p95Frame: r(pct(frames, 95)),
    dropped: frames.filter((f) => f > 32).length,
    taps: raw.taps.length,
    tapMax: r(Math.max(0, ...raw.taps)),
    tapP75: r(pct(raw.taps, 75)),
    hadSkeleton: base.hadSkeleton ?? raw.skeleton,
    lcp: raw.lcp ? r(raw.lcp) : null,
    cls: info.project.name === "pixel" ? r(raw.cls * 1000) / 1000 : null,
  };
  const dir = path.join(info.config.rootDir, "..", "results");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${out.phone}--${out.journey}.json`), JSON.stringify(out, null, 2));
  await info.attach(`${out.journey}.json`, { body: JSON.stringify(out, null, 2), contentType: "application/json" });
  return out;
}
