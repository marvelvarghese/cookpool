import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import {
  MAX_BODY,
  MAX_POINTS,
  VITALS_PATH,
  handleVitals,
  normalizeRoute,
  parseVitals,
  type VitalsDataset,
} from "@web-console-next/worker/vitals.mjs";
import { createConsoleWorker, type ApiEdgeBinding } from "@web-console-next/worker/api-forward.mjs";
import { deviceOf, painted, vitalsBody } from "@/lib/vitals";

// cookpool-native NV-3: real phones report LCP, INP, CLS, FCP, TTFB and two
// marks of ours to POST /api/v1/vitals, which the console Worker writes to
// Workers Analytics Engine without ever reaching api-edge. Nothing personal
// leaves the phone: route shapes, numbers, three coarse labels.

const APP = `${cwd()}/../../apps/web-console-next`;
const ORIGIN = "https://stage.cookpool.store";

function dataset() {
  const points: { indexes?: string[]; blobs?: string[]; doubles?: number[] }[] = [];
  const d: VitalsDataset = { writeDataPoint: (p) => void points.push(p) };
  return { d, points };
}

const post = (body: string, method = "POST") =>
  new Request(`${ORIGIN}${VITALS_PATH}`, { method, body: method === "POST" ? body : null, headers: { "content-type": "application/json" } });

describe("route shapes: no ids, slugs or codes leave the phone", () => {
  it.each([
    ["/home", "/home"],
    ["/groups/flat-4b/expense", "/groups/[id]/expense"],
    ["/dishes/dsh_01HZX9", "/dishes/[id]"],
    ["/pantry/basmati-rice", "/pantry/[id]"],
    ["/pantry/basmati-rice/check", "/pantry/[id]/check"],
    ["/pantry/list", "/pantry/list"],
    ["/recipes/new", "/recipes/new"],
    ["/money/people/sub_9", "/money/people/[id]"],
    ["/orgs/acme/projects/web/environments/prod", "/orgs/[id]/projects/[id]/environments/[id]"],
    ["/join/AB12CD", "/join/[id]"],
    ["/u/marvel", "/u/[id]"],
    ["/money?person=abc#x", "/money"],
    ["", "/"],
    ["not-a-path", "/"],
  ])("%s → %s", (input, want) => {
    expect(normalizeRoute(input)).toBe(want);
  });

  it("keeps at most six segments", () => {
    expect(normalizeRoute("/a/b/c/d/e/f/g/h")).toBe("/a/b/c/d/e/f");
  });
});

describe("parseVitals", () => {
  const good = (points: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({ device: "android", display: "installed", net: "4g", points, ...extra });

  it("keeps known metrics in range, with labels from closed lists", () => {
    const out = parseVitals(good([{ name: "INP", value: 120, rating: "good", route: "/groups/x1/expense" }]));
    expect(out).toEqual([
      { name: "INP", value: 120, rating: "good", route: "/groups/[id]/expense", launch: "", device: "android", display: "installed", net: "4g" },
    ]);
  });

  it("drops unknown metrics and impossible values one by one", () => {
    const out = parseVitals(
      good([
        { name: "LCP", value: 900, route: "/home" },
        { name: "evil", value: 1, route: "/home" },
        { name: "CLS", value: 11, route: "/home" },
        { name: "INP", value: -1, route: "/home" },
        { name: "TTFB", value: Number.NaN, route: "/home" },
        { name: "launch-painted", value: 380, route: "/home", launch: "warm" },
      ]),
    );
    expect(out?.map((p) => p.name)).toEqual(["LCP", "launch-painted"]);
    expect(out?.[1]?.launch).toBe("warm");
  });

  it("free text in a label never survives", () => {
    const out = parseVitals(good([{ name: "LCP", value: 1, rating: "<script>", route: "/home" }], { device: "Pixel 7 of Asha", net: "wifi" }));
    expect(out?.[0]).toMatchObject({ rating: "", device: "other", net: "unknown" });
  });

  it("caps the number of points", () => {
    const many = Array.from({ length: 40 }, () => ({ name: "LCP", value: 1, route: "/home" }));
    expect(parseVitals(good(many))).toHaveLength(MAX_POINTS);
  });

  it.each([["not json"], ["{}"], ['{"points":"x"}'], [""], ["x".repeat(MAX_BODY + 1)]])("refuses %#", (body) => {
    expect(parseVitals(body)).toBeNull();
  });
});

describe("POST /api/v1/vitals", () => {
  it("writes one point per metric and answers 204", async () => {
    const { d, points } = dataset();
    const res = await handleVitals(post(JSON.stringify({ device: "ios", display: "browser", net: "unknown", points: [{ name: "CLS", value: 0.02, rating: "good", route: "/money" }] })), d);
    expect(res.status).toBe(204);
    expect(points).toEqual([{ indexes: ["CLS"], blobs: ["CLS", "/money", "good", "ios", "browser", "unknown", ""], doubles: [0.02] }]);
  });

  it("accepts and drops when the deploy has no dataset (dev, local)", async () => {
    const res = await handleVitals(post(JSON.stringify({ points: [] })), undefined);
    expect(res.status).toBe(204);
  });

  it("a failing write is a lost point, not a 500", async () => {
    const res = await handleVitals(post(JSON.stringify({ points: [{ name: "LCP", value: 1, route: "/" }] })), { writeDataPoint: () => { throw new Error("x"); } });
    expect(res.status).toBe(204);
  });

  it("400 for a bad body, 405 for anything but POST", async () => {
    expect((await handleVitals(post("nope"), undefined)).status).toBe(400);
    expect((await handleVitals(post("", "GET"), undefined)).status).toBe(405);
  });

  it("the console Worker answers it itself: api-edge never sees it", async () => {
    const sent: Request[] = [];
    const edge: ApiEdgeBinding = { fetch: async (r: Request) => (sent.push(r), Response.json({})) };
    const { d, points } = dataset();
    const worker = createConsoleWorker(async () => ({ default: { fetch: async () => new Response("next") } }));
    const res = await worker.fetch(post(JSON.stringify({ points: [{ name: "FCP", value: 300, route: "/home" }] })), { API_EDGE: edge, VITALS: d }, {});
    expect(res.status).toBe(204);
    expect(sent).toHaveLength(0);
    expect(points).toHaveLength(1);
    // Every other /api path still goes to api-edge.
    await worker.fetch(new Request(`${ORIGIN}/api/v1/kitchen/me/home`), { API_EDGE: edge, VITALS: d }, {});
    expect(sent).toHaveLength(1);
  });
});

describe("the browser side", () => {
  it("names the phone, never more", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148")).toBe("ios");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36")).toBe("android");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(deviceOf("curl/8")).toBe("other");
  });

  it("sends shapes and rounded numbers the worker accepts", () => {
    const body = vitalsBody([{ name: "tab-switch", value: 212.34567, rating: "", route: "/groups/flat-4b" }], { ua: "Android", installed: true, net: "4g" });
    expect(JSON.parse(body)).toEqual({ device: "android", display: "installed", net: "4g", points: [{ name: "tab-switch", value: 212.346, rating: "", route: "/groups/[id]" }] });
    expect(parseVitals(body)).toHaveLength(1);
  });

  it("painted means the canvas page is up and no skeleton is left", () => {
    const doc = (page: boolean, skeleton: boolean) =>
      ({ querySelector: (s: string) => (s.includes("data-cv") ? (page ? {} : null) : skeleton ? {} : null) }) as unknown as Document;
    expect(painted(doc(true, false))).toBe(true);
    expect(painted(doc(true, true))).toBe(false);
    expect(painted(doc(false, false))).toBe(false);
  });

  it("is mounted once, in the providers", () => {
    const src = readFileSync(`${APP}/src/app/providers.tsx`, "utf8");
    expect(src.match(/<Vitals \/>/g)).toHaveLength(1);
  });

  it("stage and prod write to their own dataset; dev has none", () => {
    const cfg = readFileSync(`${APP}/wrangler.jsonc`, "utf8");
    expect(cfg).toContain('"dataset": "cookpool_vitals_stage"');
    expect(cfg).toContain('"dataset": "cookpool_vitals_prod"');
    expect(cfg.match(/"binding": "VITALS"/g)).toHaveLength(2);
  });
});
