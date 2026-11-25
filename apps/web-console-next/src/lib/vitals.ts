/**
 * cookpool-native NV-3: what real phones report, from the browser.
 *
 * web-vitals' LCP, INP, CLS, FCP and TTFB, plus two marks of our own:
 * - `launch-painted`: from the navigation to the first moment the page shows
 *   data (the canvas page is up and no skeleton is left). `cold` when the
 *   service worker did not serve the launch, `warm` when it did: the warm
 *   number is NV-4's budget (≤ 400 ms).
 * - `tab-switch`: from a tap on a tab to that tab painted with data.
 *
 * Points are batched and sent with `sendBeacon` when the page is hidden (the
 * moment a phone may kill it), to `/api/v1/vitals` (src/worker/vitals.mjs).
 * Nothing personal leaves: route shapes, numbers and three coarse labels.
 */
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from "web-vitals";
import { VITALS_PATH, normalizeRoute, type VitalName } from "@/worker/vitals.mjs";

/** The canvas page, and the skeleton's shimmer (components/ui/skeleton.tsx). */
export const PAGE_SELECTOR = '[data-cv="page"]';
export const SKELETON_SELECTOR = '[class*="animate-shimmer"]';
/** A tab in the floating bar (components/kitchen/tab-bar.tsx). */
export const TAB_SELECTOR = 'nav[aria-label="Main"] a[href]';
const GIVE_UP_MS = 15_000;

export interface OutPoint {
  name: VitalName;
  value: number;
  rating: string;
  route: string;
  launch?: "cold" | "warm";
}

/** The phone kind, from the user agent: nothing finer leaves the device. */
export function deviceOf(ua: string): "ios" | "android" | "desktop" | "other" {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua))) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}

/** The connection's class (Network Information API, Chromium only). */
export function netOf(nav: Navigator): "4g" | "3g" | "2g" | "slow-2g" | "unknown" {
  const t = (nav as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  return t === "4g" || t === "3g" || t === "2g" || t === "slow-2g" ? t : "unknown";
}

/** The body the worker reads (vitals.mjs parseVitals). */
export function vitalsBody(points: readonly OutPoint[], env: { ua: string; installed: boolean; net: string }): string {
  return JSON.stringify({
    device: deviceOf(env.ua),
    display: env.installed ? "installed" : "browser",
    net: env.net,
    points: points.map((p) => ({ ...p, route: normalizeRoute(p.route), value: Math.round(p.value * 1000) / 1000 })),
  });
}

/** True when the page shows data: the canvas page is up and no skeleton is left. */
export function painted(doc: Document): boolean {
  return doc.querySelector(PAGE_SELECTOR) !== null && doc.querySelector(SKELETON_SELECTOR) === null;
}

/** Call `done(now)` once `painted` holds, watching the DOM; give up after 15 s. */
function whenPainted(done: (at: number) => void, guard: () => boolean = () => true): () => void {
  let over = false;
  const finish = (): void => {
    if (over) return;
    if (painted(document) && guard()) {
      over = true;
      obs.disconnect();
      clearTimeout(timer);
      done(performance.now());
    }
  };
  const obs = new MutationObserver(finish);
  obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  const timer = setTimeout(() => {
    over = true;
    obs.disconnect();
  }, GIVE_UP_MS);
  queueMicrotask(finish);
  return () => {
    over = true;
    obs.disconnect();
    clearTimeout(timer);
  };
}

let started = false;

/** Start reporting (once per document). Returns a stop for tests and hot reload. */
export function startVitals(): () => void {
  if (started || typeof window === "undefined" || typeof navigator.sendBeacon !== "function") return () => undefined;
  started = true;
  const queue: OutPoint[] = [];
  const add = (p: OutPoint): void => {
    queue.push(p);
    if (queue.length >= 20) flush();
  };
  const flush = (): void => {
    if (queue.length === 0) return;
    const body = vitalsBody(queue.splice(0), {
      ua: navigator.userAgent,
      installed: window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
      net: netOf(navigator),
    });
    try {
      navigator.sendBeacon(VITALS_PATH, new Blob([body], { type: "application/json" }));
    } catch {
      // Best-effort: a lost batch is a lost batch.
    }
  };

  const fromWeb = (m: Metric): void => add({ name: m.name as VitalName, value: m.value, rating: m.rating, route: location.pathname });
  onLCP(fromWeb);
  onINP(fromWeb);
  onCLS(fromWeb);
  onFCP(fromWeb);
  onTTFB(fromWeb);

  // The launch: performance.now() counts from this document's navigation.
  const launch: "cold" | "warm" = navigator.serviceWorker?.controller ? "warm" : "cold";
  const launchRoute = location.pathname;
  const stopLaunch = whenPainted((at) => add({ name: "launch-painted", value: at, rating: "", route: launchRoute, launch }));

  // A tab: from the tap to that tab painted.
  let stopTab: (() => void) | null = null;
  const onTap = (e: Event): void => {
    const a = (e.target as Element | null)?.closest?.(TAB_SELECTOR) as HTMLAnchorElement | null;
    if (!a) return;
    const to = new URL(a.href, location.href).pathname;
    if (to === location.pathname) return;
    const t0 = performance.now();
    stopTab?.();
    stopTab = whenPainted(
      (at) => add({ name: "tab-switch", value: at - t0, rating: "", route: to }),
      () => location.pathname === to,
    );
  };
  document.addEventListener("click", onTap, { capture: true, passive: true });

  const onHide = (): void => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", flush);

  return () => {
    stopLaunch();
    stopTab?.();
    document.removeEventListener("click", onTap, { capture: true });
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", flush);
    flush();
    started = false;
  };
}
