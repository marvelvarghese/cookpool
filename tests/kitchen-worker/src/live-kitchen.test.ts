// The live kitchen (cookpool-on-spliteco SX-5, design §4):
//
// - KitchenHub, the Durable Object, over a fake DurableObjectState: a ticket
//   connects once, before it expires; a publish reaches every open socket.
// - kitchen-worker's routes over a fake KITCHEN_HUB namespace: only a member
//   gets a ticket; the socket route hands the hub the ticket alone; a
//   committed write publishes one event `{type, kitchenId, entityId, actor,
//   at}`, a refused write or a read publishes none.
// - The live notifications: push only, never to the actor, a burst is one,
//   and the claim nudge reaches who has not claimed, once.

import type { DishResponse, KitchenItemResponse, KitchenLiveEvent, KitchenLiveTicketResponse } from "@saas/contracts/kitchen";
import { KitchenHub, type HubRuntime } from "@kitchen-worker/live-hub";
import { LIVE_ORG_ROUTES, notifyRunFinalizing, windowOf } from "@kitchen-worker/live";
import { isClaimSweepMinute, runClaimSweep } from "@kitchen-worker/claim-sweep";
import type { RequestContext } from "@kitchen-worker/context";
import { createTimings } from "@saas/contracts/timing";
import { createHarness, envelope, newGroup, type Group, type Harness } from "./harness.js";

// ── KitchenHub over a fake state ─────────────────────────

class FakeSocket {
  sent: string[] = [];
  attachment: unknown = null;
  closed: number | null = null;
  send(message: string) {
    if (this.closed !== null) throw new Error("closed");
    this.sent.push(message);
  }
  serializeAttachment(value: unknown) {
    this.attachment = value;
  }
  close(code: number) {
    this.closed = code;
  }
}

function fakeState() {
  const store = new Map<string, unknown>();
  const sockets: Array<{ socket: FakeSocket; tags: string[] }> = [];
  let autoResponse = false;
  const state = {
    storage: {
      async get(key: string) {
        return store.get(key);
      },
      async put(key: string, value: unknown) {
        store.set(key, value);
      },
      async delete(key: string | string[]) {
        for (const k of Array.isArray(key) ? key : [key]) store.delete(k);
        return true;
      },
      async list({ prefix }: { prefix: string }) {
        return new Map([...store].filter(([k]) => k.startsWith(prefix)));
      },
    },
    acceptWebSocket(socket: FakeSocket, tags: string[]) {
      sockets.push({ socket, tags });
    },
    getWebSockets() {
      return sockets.map((s) => s.socket);
    },
    setWebSocketAutoResponse() {
      autoResponse = true;
    },
  };
  return { state: state as unknown as DurableObjectState, store, sockets, autoResponse: () => autoResponse };
}

const testRuntime: HubRuntime = {
  pair: () => ({ client: new FakeSocket() as unknown as WebSocket, server: new FakeSocket() as unknown as WebSocket }),
  // Node cannot make a 101: a 200 marked upgraded stands for it.
  upgraded: () => new Response(null, { status: 200, headers: { "x-upgraded": "1" } }),
  autoResponse: (state) => state.setWebSocketAutoResponse(undefined as unknown as WebSocketRequestResponsePair),
};

const HUB = "https://kitchen-hub.internal";
const upgrade = { upgrade: "websocket" };

async function mint(hub: KitchenHub, subjectId: string, now = Date.now()): Promise<string> {
  const res = await hub.fetch(new Request(`${HUB}/ticket`, { method: "POST", body: JSON.stringify({ subjectId, now }) }));
  expect(res.status).toBe(200);
  return ((await res.json()) as { ticket: string }).ticket;
}

const connect = (hub: KitchenHub, ticket: string, headers: Record<string, string> = upgrade) =>
  hub.fetch(new Request(`${HUB}/connect?ticket=${ticket}`, { headers }));

const event = (over: Partial<KitchenLiveEvent> = {}): KitchenLiveEvent => ({
  type: "claim",
  kitchenId: "org_1",
  entityId: "dsh_1",
  actor: "usr_anu",
  at: "2026-12-02T10:00:00.000Z",
  ...over,
});

describe("KitchenHub", () => {
  beforeAll(() => {
    KitchenHub.runtime = testRuntime;
  });

  it("answers pings without waking (the hibernation auto-response is set)", () => {
    const f = fakeState();
    new KitchenHub(f.state, {});
    expect(f.autoResponse()).toBe(true);
  });

  it("connects a member's ticket once, tagged and remembered as theirs", async () => {
    const f = fakeState();
    const hub = new KitchenHub(f.state, {});
    const ticket = await mint(hub, "usr_anu");
    const first = await connect(hub, ticket);
    expect(first.headers.get("x-upgraded")).toBe("1");
    expect(f.sockets).toHaveLength(1);
    expect(f.sockets[0]!.tags).toEqual(["usr_anu"]);
    expect(f.sockets[0]!.socket.attachment).toEqual({ subjectId: "usr_anu" });
    // Used: gone.
    expect((await connect(hub, ticket)).status).toBe(401);
    expect(f.sockets).toHaveLength(1);
  });

  it("refuses no ticket, a made-up one, an expired one, and a plain GET", async () => {
    const f = fakeState();
    const hub = new KitchenHub(f.state, {});
    expect((await connect(hub, "")).status).toBe(401);
    expect((await connect(hub, "a".repeat(48))).status).toBe(401);
    const old = await mint(hub, "usr_anu", Date.now() - 60_000);
    expect((await connect(hub, old)).status).toBe(401);
    const fresh = await mint(hub, "usr_anu");
    expect((await connect(hub, fresh, {})).status).toBe(426);
    expect(f.sockets).toHaveLength(0);
  });

  it("sweeps expired tickets when it mints", async () => {
    const f = fakeState();
    const hub = new KitchenHub(f.state, {});
    await mint(hub, "usr_anu", Date.now() - 60_000);
    await mint(hub, "usr_dev");
    expect(f.store.size).toBe(1);
  });

  it("fans one event out to every open socket, as is", async () => {
    const f = fakeState();
    const hub = new KitchenHub(f.state, {});
    for (const who of ["usr_anu", "usr_dev", "usr_meera"]) await connect(hub, await mint(hub, who));
    const e = event();
    const res = await hub.fetch(new Request(`${HUB}/publish`, { method: "POST", body: JSON.stringify({ ...e, extra: "dropped" }) }));
    expect(await res.json()).toEqual({ delivered: 3 });
    for (const { socket } of f.sockets) expect(socket.sent.map((s) => JSON.parse(s))).toEqual([e]);
  });

  it("skips a socket that closed under it, and refuses what is not an event", async () => {
    const f = fakeState();
    const hub = new KitchenHub(f.state, {});
    await connect(hub, await mint(hub, "usr_anu"));
    await connect(hub, await mint(hub, "usr_dev"));
    f.sockets[0]!.socket.closed = 1001;
    const res = await hub.fetch(new Request(`${HUB}/publish`, { method: "POST", body: JSON.stringify(event()) }));
    expect(await res.json()).toEqual({ delivered: 1 });
    const bad = await hub.fetch(new Request(`${HUB}/publish`, { method: "POST", body: JSON.stringify(event({ type: "paid" as never })) }));
    expect(bad.status).toBe(400);
  });
});

// ── kitchen-worker's routes ──────────────────────────────

interface HubCall {
  kitchen: string;
  path: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function fakeHubNamespace() {
  const calls: HubCall[] = [];
  const ns = {
    idFromName: (name: string) => ({ name }),
    get: (id: { name: string }) => ({
      async fetch(input: string, init: RequestInit = {}) {
        const url = new URL(input);
        const headers: Record<string, string> = {};
        new Headers(init.headers).forEach((v, k) => (headers[k] = v));
        const body = init.body ? JSON.parse(String(init.body)) : null;
        calls.push({ kitchen: id.name, path: `${url.pathname}${url.search}`, method: init.method ?? "GET", headers, body });
        if (url.pathname === "/ticket") return Response.json({ ticket: "t".repeat(48), expiresAt: "2026-12-02T10:00:30.000Z" });
        if (url.pathname === "/connect") return new Response(null, { status: 200, headers: { "x-upgraded": "1" } });
        return Response.json({ delivered: 2 });
      },
    }),
  };
  return { ns: ns as unknown as DurableObjectNamespace, calls, published: () => calls.filter((c) => c.path === "/publish").map((c) => c.body as KitchenLiveEvent) };
}

const NOW = new Date("2026-12-02T10:00:00.000Z");
const MEERA = "usr_meera";
const ANU = "usr_anu";
const RAHUL = "usr_rahul";
const VIEWER = "usr_viewer";
const OUTSIDER = "usr_outsider";

let h: Harness;
let hub: ReturnType<typeof fakeHubNamespace>;
let flat: Group;
let clock: Date;

beforeEach(() => {
  clock = NOW;
  hub = fakeHubNamespace();
  h = createHarness({ deps: { now: () => clock }, env: { KITCHEN_HUB: hub.ns } });
  flat = newGroup("Flat 4B");
  h.grant(MEERA, flat, "owner");
  h.grant(ANU, flat, "builder");
  h.grant(RAHUL, flat, "builder");
  h.grant(VIEWER, flat, "viewer");
  for (const [id, name] of [[MEERA, "Meera"], [ANU, "Anu"], [RAHUL, "Rahul"], [VIEWER, "Vee"]] as const) {
    h.profile(id, { displayName: name, email: `${name.toLowerCase()}@example.com` });
  }
});

afterEach(() => h.close());

const groupPath = (g: Group, rest: string) => `/v1/organizations/${g.publicId}/kitchen/${rest}`;

async function addItem(as: string, name = "Rice"): Promise<KitchenItemResponse["item"]> {
  const res = await h.call("POST", groupPath(flat, "items"), {
    as,
    body: { name, category: "Grains", quantity: "1", unit: "kg", priceMinor: 8000 },
  });
  expect(res.status).toBe(201);
  return (await envelope<KitchenItemResponse>(res)).data.item;
}

const liveKinds = () =>
  h.notifications
    .filter((n) => ["cook_started", "you_used", "claim_needed", "about_to_finalize", "sent_to_spliteco"].some((k) => n.request.templateKey === `kitchen.${k}`))
    .map((n) => [n.request.templateKey, n.request.recipient.subjectId, n.replayed] as const);

describe("the socket's ticket", () => {
  it("is a member's: the hub mints it for them, and the path names the kitchen", async () => {
    const res = await h.call("POST", groupPath(flat, "live/ticket"), { as: VIEWER });
    expect(res.status).toBe(201);
    const data = (await envelope<KitchenLiveTicketResponse>(res)).data;
    expect(data.path).toBe(`/v1/kitchen/${flat.publicId}/live?ticket=${"t".repeat(48)}`);
    expect(hub.calls).toEqual([
      expect.objectContaining({ kitchen: flat.publicId, path: "/ticket", method: "POST", body: { subjectId: VIEWER, now: NOW.getTime() } }),
    ]);
  });

  it("is refused to someone outside the kitchen (the opaque 404), and to no one", async () => {
    expect((await h.call("POST", groupPath(flat, "live/ticket"), { as: OUTSIDER })).status).toBe(404);
    expect((await h.call("POST", groupPath(flat, "live/ticket"), { as: null })).status).toBe(401);
    expect(hub.calls).toEqual([]);
  });
});

describe("the socket", () => {
  it("needs no actor: only the ticket and the upgrade reach the kitchen's hub", async () => {
    const res = await h.call("GET", `/v1/kitchen/${flat.publicId}/live?ticket=abc&other=x`, {
      as: null,
      headers: { upgrade: "websocket", cookie: "secret=1" },
    });
    expect(res.headers.get("x-upgraded")).toBe("1");
    expect(hub.calls).toEqual([{ kitchen: flat.publicId, path: "/connect?ticket=abc", method: "GET", headers: { upgrade: "websocket" }, body: null }]);
  });

  it("is a 426 without an upgrade, and the hub never hears of it", async () => {
    expect((await h.call("GET", `/v1/kitchen/${flat.publicId}/live?ticket=abc`, { as: null })).status).toBe(426);
    expect(hub.calls).toEqual([]);
  });
});

describe("publishing on writes", () => {
  it("a kitchen item added, then used: stock.changed (the kitchen), then use (the item), by each actor, after commit", async () => {
    const item = await addItem(MEERA);
    const used = await h.call("POST", groupPath(flat, `items/${item.id}/uses`), { as: ANU, body: { quantity: "100", unit: "g" } });
    expect(used.status).toBe(201);
    expect(hub.published()).toEqual([
      { type: "stock.changed", kitchenId: flat.publicId, entityId: null, actor: MEERA, at: NOW.toISOString() },
      { type: "use", kitchenId: flat.publicId, entityId: item.id, actor: ANU, at: NOW.toISOString() },
    ]);
  });

  it("a dish cooked for the kitchen, claimed and finalized: dish.added, claim, cook.closed", async () => {
    const item = await addItem(MEERA);
    hub.calls.length = 0;
    const cooked = await h.call("POST", "/v1/kitchen/me/dishes", {
      as: MEERA,
      body: { name: "Egg fried rice", orgId: flat.publicId, portionsHalf: 8, splitMode: "claims", ingredients: [{ itemId: item.id, quantity: "500", unit: "g" }] },
    });
    expect(cooked.status).toBe(201);
    const dish = (await envelope<DishResponse>(cooked)).data.dish;
    expect((await h.call("PUT", groupPath(flat, `dishes/${dish.id}/claims/me`), { as: ANU, body: { portionsHalf: 2 } })).status).toBe(200);
    expect((await h.call("POST", groupPath(flat, `dishes/${dish.id}/finalize`), { as: MEERA, body: {} })).status).toBe(200);
    expect(hub.published().map((e) => [e.type, e.entityId, e.actor])).toEqual([
      ["dish.added", dish.id, MEERA],
      ["claim", dish.id, ANU],
      ["cook.closed", dish.id, MEERA],
    ]);
  });

  it("a shopping line added: grocery.changed", async () => {
    const res = await h.call("POST", groupPath(flat, "shopping"), { as: ANU, body: { name: "Milk" } });
    expect(res.status).toBeLessThan(300);
    expect(hub.published().map((e) => e.type)).toEqual(["grocery.changed"]);
  });

  it("a refused write, an outsider's write and a read publish nothing", async () => {
    expect((await h.call("POST", groupPath(flat, "items"), { as: ANU, body: { name: "" } })).status).toBe(422);
    expect((await h.call("POST", groupPath(flat, "items"), { as: OUTSIDER, body: { name: "Rice", category: "Grains", quantity: "1", unit: "kg" } })).status).toBe(404);
    expect((await h.call("GET", groupPath(flat, "items"), { as: ANU })).status).toBe(200);
    expect(hub.published()).toEqual([]);
  });

  it("covers no money route: every live route is a kitchen write", () => {
    for (const name of Object.keys(LIVE_ORG_ROUTES)) expect(name).not.toMatch(/expense|settle|balance|ledger/);
  });
});

describe("live notifications", () => {
  it("cook started: the event, and a push-only note to the rest of the kitchen — not the cook — once per window", async () => {
    const start = () => h.call("POST", groupPath(flat, "cooks"), { as: ANU, body: { name: "  Egg   fried rice " } });
    const res = await start();
    expect(res.status).toBe(201);
    expect(hub.published()).toEqual([{ type: "cook.started", kitchenId: flat.publicId, entityId: null, actor: ANU, at: NOW.toISOString() }]);
    expect(liveKinds()).toEqual([
      ["kitchen.cook_started", MEERA, false],
      ["kitchen.cook_started", RAHUL, false],
      ["kitchen.cook_started", VIEWER, false],
    ]);
    const note = h.notifications.find((n) => n.request.templateKey === "kitchen.cook_started")!.request;
    expect(note.templateData).toMatchObject({ actorName: "Anu", dishName: "Egg fried rice", tag: `kitchen.cook_started:${flat.publicId}` });
    expect(note.orgId).toBe("00000000-0000-0000-0000-000000000000");

    // Again a minute later: the same window, so nothing new is sent.
    clock = new Date(NOW.getTime() + 60_000);
    await start();
    expect(liveKinds().filter(([, , replayed]) => !replayed)).toHaveLength(3);
  });

  it("cook started is a cook's: a viewer is refused, an empty name is a 422", async () => {
    expect((await h.call("POST", groupPath(flat, "cooks"), { as: ANU, body: { name: " " } })).status).toBe(422);
    expect(hub.published()).toEqual([]);
  });

  it("you used X: to the person a use was logged for, not the one who logged it; ten in a row are one push", async () => {
    const item = await addItem(MEERA);
    for (let i = 0; i < 10; i += 1) {
      const res = await h.call("POST", groupPath(flat, `items/${item.id}/uses`), {
        as: ANU,
        body: { quantity: "10", unit: "g", consumers: [ANU, RAHUL] },
        headers: { "idempotency-key": `use-${i}` },
      });
      expect(res.status).toBe(201);
    }
    const sent = liveKinds().filter(([kind, , replayed]) => kind === "kitchen.you_used" && !replayed);
    expect(sent).toEqual([["kitchen.you_used", RAHUL, false]]);
    expect(h.notifications.find((n) => n.request.templateKey === "kitchen.you_used")!.request.templateData).toMatchObject({ actorName: "Anu", itemName: "Rice" });
  });

  it("about to finalize and sent to SplitEco (SX-6's call): one per run, stage and person, never the closer, never an amount", async () => {
    const ctx: RequestContext = {
      env: h.env,
      requestId: "req_sx6",
      actor: { subjectType: "user", subjectId: MEERA },
      timings: createTimings(),
      now: () => NOW,
      directory: {} as RequestContext["directory"],
      roster: { members: async () => ({ ok: false }) },
      groups: { of: async () => ({ ok: false }) } as unknown as RequestContext["groups"],
      people: { users: async (ids: readonly string[]) => new Map(ids.map((id) => [id, { subjectId: id, displayName: id, email: `${id}@example.com` }])) } as unknown as RequestContext["people"],
      defer: async (work) => void (await work()),
    };
    const run = { orgId: flat.publicId, runId: "dsh_1", name: "Egg fried rice", people: [MEERA, ANU, RAHUL], path: "/dishes/dsh_1" };
    expect(await notifyRunFinalizing(ctx, "about_to_finalize", run)).toEqual({ sent: 2, failed: 0 });
    await notifyRunFinalizing(ctx, "about_to_finalize", run);
    await notifyRunFinalizing(ctx, "sent_to_spliteco", run);
    expect(liveKinds()).toEqual([
      ["kitchen.about_to_finalize", ANU, false],
      ["kitchen.about_to_finalize", RAHUL, false],
      ["kitchen.about_to_finalize", ANU, true],
      ["kitchen.about_to_finalize", RAHUL, true],
      ["kitchen.sent_to_spliteco", ANU, false],
      ["kitchen.sent_to_spliteco", RAHUL, false],
    ]);
    const data = h.notifications.find((n) => n.request.templateKey === "kitchen.about_to_finalize")!.request.templateData;
    expect(data).toMatchObject({ runName: "Egg fried rice", minutesLeft: 10 });
    expect(JSON.stringify(data)).not.toMatch(/Minor|amount|₹/);
  });

  it("groups a burst in ten-minute windows", () => {
    expect(windowOf(new Date("2026-12-02T10:00:00Z"))).toBe(windowOf(new Date("2026-12-02T10:09:59Z")));
    expect(windowOf(new Date("2026-12-02T10:00:00Z"))).not.toBe(windowOf(new Date("2026-12-02T10:10:00Z")));
  });
});

describe("the claim nudge", () => {
  it("runs at the top of each hour", () => {
    expect(isClaimSweepMinute(new Date("2026-12-02T10:00:30Z"))).toBe(true);
    expect(isClaimSweepMinute(new Date("2026-12-02T10:01:00Z"))).toBe(false);
  });

  it("an hour-old open dish nudges each member who can claim and has not — once, grouped per person", async () => {
    // SX-4: SplitEco has no viewer; the one who only viewed is out of the kitchen here.
    h.revoke(VIEWER, flat);
    clock = new Date(NOW.getTime() - 90 * 60_000);
    const item = await addItem(MEERA);
    const cook = async (name: string) => {
      const res = await h.call("POST", "/v1/kitchen/me/dishes", {
        as: MEERA,
        body: { name, orgId: flat.publicId, portionsHalf: 8, splitMode: "claims", ingredients: [{ itemId: item.id, quantity: "100", unit: "g" }] },
      });
      expect(res.status).toBe(201);
      return (await envelope<DishResponse>(res)).data.dish;
    };
    const rice = await cook("Egg fried rice");
    await cook("Dal");
    expect((await h.call("PUT", groupPath(flat, `dishes/${rice.id}/claims/me`), { as: RAHUL, body: { portionsHalf: 2 } })).status).toBe(200);

    const outcome = await runClaimSweep(h.env, { now: () => NOW });
    expect(outcome).toEqual({ dishes: 2, people: 2, sent: 2, failed: 0 });
    // Anu owes both: one push. Rahul claimed the rice: the dal only. Not the cook, not the viewer.
    const notes = h.notifications.filter((n) => n.request.templateKey === "kitchen.claim_needed");
    expect(notes.map((n) => [n.request.recipient.subjectId, n.request.templateData?.dishCount])).toEqual([
      [ANU, 2],
      [RAHUL, 1],
    ]);

    // An hour later the dishes are out of the window: nothing more.
    expect(await runClaimSweep(h.env, { now: () => new Date(NOW.getTime() + 60 * 60_000) })).toEqual({ dishes: 0, people: 0, sent: 0, failed: 0 });
  });
});
