// cookpool-native NV-3: FIELD VITALS. Real phones report how the app feels
// (LCP, INP, CLS, FCP, TTFB, and two marks of our own: a launch painting
// data, a tab switch painting) to `POST /api/v1/vitals` on the app's own
// address. The console Worker answers it itself, before api-edge (it is not
// an API call: nothing is read back, and no account is involved), and writes
// one Workers Analytics Engine point per metric to the `VITALS` dataset.
//
// NOTHING PERSONAL. No token, no account, no address, no user agent: a
// metric's name and value, the route's SHAPE (ids replaced by `[id]`, here
// and in the browser), and three coarse labels (phone kind, installed or in
// a browser, connection class). The body is size-capped and every field is
// checked against a closed list, so the dataset can't be filled with text.
//
// Plain JavaScript with vitals.d.mts beside it, like api-forward.mjs: the
// browser imports `normalizeRoute` from here too.

export const VITALS_PATH = "/api/v1/vitals";
export const MAX_BODY = 8 * 1024;
export const MAX_POINTS = 24;

/** The metrics, and the largest value each may take (ms, except CLS). */
export const METRICS = Object.freeze({
  LCP: 60_000,
  INP: 60_000,
  CLS: 10,
  FCP: 60_000,
  TTFB: 60_000,
  "launch-painted": 60_000,
  "tab-switch": 60_000,
});

export const RATINGS = Object.freeze(["good", "needs-improvement", "poor"]);
export const DEVICES = Object.freeze(["ios", "android", "desktop", "other"]);
export const DISPLAYS = Object.freeze(["installed", "browser"]);
export const NETS = Object.freeze(["4g", "3g", "2g", "slow-2g", "unknown"]);
export const LAUNCHES = Object.freeze(["cold", "warm", ""]);

const SEGMENT = /^[a-z][a-z-]{0,23}$/;

/**
 * A path's shape: `/groups/flat-4b/expense` → `/groups/[id]/expense`. Where
 * the app's route tree (src/app) has a dynamic segment, whatever sits there
 * becomes `[id]` unless it is one of that folder's own static pages (`/pantry/
 * list` stays; `/pantry/basmati-rice`, an item named by its person, does
 * not). Anywhere else a segment survives only as a plain lowercase word.
 */
export function normalizeRoute(pathname) {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) return "/";
  const path = pathname.split(/[?#]/)[0];
  const parts = path.split("/").filter(Boolean).slice(0, 6);
  const out = parts.map((p, i) => {
    const statics = DYNAMIC_AFTER[parts[i - 1]];
    if (i > 0 && statics && Object.prototype.hasOwnProperty.call(DYNAMIC_AFTER, parts[i - 1])) return statics.includes(p) ? p : "[id]";
    return SEGMENT.test(p) ? p : "[id]";
  });
  return `/${out.join("/")}`;
}

/** Folders whose next segment is dynamic in src/app, with their static pages. */
const DYNAMIC_AFTER = Object.freeze({
  pantry: ["list", "new", "run"],
  recipes: ["new"],
  orgs: ["new"],
  groups: [],
  dishes: [],
  people: [],
  join: [],
  p: [],
  r: [],
  u: [],
  projects: [],
  environments: [],
  webhooks: [],
});

const pick = (v, list, dflt) => (typeof v === "string" && list.includes(v) ? v : dflt);

/**
 * The body's points, checked: `{ points: [{ name, value, rating, route,
 * launch? }], device, display, net }`. Null when the body is not that shape;
 * unknown metrics and out-of-range values are dropped one by one.
 */
export function parseVitals(text) {
  if (typeof text !== "string" || text.length === 0 || text.length > MAX_BODY) return null;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!body || typeof body !== "object" || !Array.isArray(body.points)) return null;
  const device = pick(body.device, DEVICES, "other");
  const display = pick(body.display, DISPLAYS, "browser");
  const net = pick(body.net, NETS, "unknown");
  const points = [];
  for (const p of body.points.slice(0, MAX_POINTS)) {
    if (!p || typeof p !== "object") continue;
    const max = Object.prototype.hasOwnProperty.call(METRICS, p.name) ? METRICS[p.name] : undefined;
    if (max === undefined) continue;
    if (typeof p.value !== "number" || !Number.isFinite(p.value) || p.value < 0 || p.value > max) continue;
    points.push({
      name: p.name,
      value: p.value,
      rating: pick(p.rating, RATINGS, ""),
      route: normalizeRoute(p.route),
      launch: pick(p.launch, LAUNCHES, ""),
      device,
      display,
      net,
    });
  }
  return points;
}

/**
 * Answer `POST /api/v1/vitals`: write the points to `dataset` (the VITALS
 * Analytics Engine binding) and say 204. A deploy without the binding (dev,
 * local) accepts and drops them, so the browser never retries. Anything but a
 * POST is 405; a malformed body is 400.
 */
export async function handleVitals(request, dataset) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST", "cache-control": "no-store" } });
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return new Response(null, { status: 413, headers: { "cache-control": "no-store" } });
  const points = parseVitals(await request.text());
  if (points === null) return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  if (dataset && typeof dataset.writeDataPoint === "function") {
    for (const p of points) {
      try {
        dataset.writeDataPoint({
          indexes: [p.name],
          // blob1..blob7: name, route, rating, device, display, net, launch
          blobs: [p.name, p.route, p.rating, p.device, p.display, p.net, p.launch],
          doubles: [p.value],
        });
      } catch {
        // Analytics is best-effort: a write that fails is a point lost, never a 500.
      }
    }
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
