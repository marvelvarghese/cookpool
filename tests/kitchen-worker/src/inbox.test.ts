// Home's inbox (CP-19): GET /v1/kitchen/me/inbox — dishes to claim or
// finalize, items to use soon, payments the caller owes and open flags on
// their entries, most urgent first — and the service-internal balance route
// membership-worker asks before anyone leaves a group
// (GET /v1/internal/kitchen/organizations/{org}/subjects/{usr}/balance).
// Through the router, against real SQLite (every migration applied), the real
// policy grants, membership's answers and identity's names.

import type {
  ClaimDishInboxItem,
  DishResponse,
  
  InboxItem,
  InboxResponse,
  KitchenDish,
  KitchenItem,
  KitchenItemResponse,
  
  
  UseSoonInboxItem,
} from "@saas/contracts/kitchen";
import { INBOX_USE_SOON_MAX } from "@saas/contracts/kitchen";
import type { OrganizationRole } from "@saas/contracts/policy";
import { authorize } from "@saas/policy-engine";
import { FINALIZE_ROLES, perPortionMinor } from "@kitchen-worker/inbox";
import { createHarness, envelope, newGroup, type Envelope, type Group, type Harness } from "./harness.js";

const NOW = new Date("2026-11-02T12:00:00.000Z");
const TODAY = "2026-11-02";
const day = (offset: number) => new Date(Date.parse(`${TODAY}T00:00:00.000Z`) + offset * 86_400_000).toISOString().slice(0, 10);

const RAHUL = "usr_rahul"; // builder in Flat 4B, viewer in the Lunch club
const ANU = "usr_anu"; // owner of Flat 4B
const DEV = "usr_dev"; // builder in Flat 4B
const VIEWER = "usr_viewer"; // viewer in Flat 4B
const KIRAN = "usr_kiran"; // owner of the Lunch club
const OUTSIDER = "usr_outsider"; // another flat entirely
const LONER = "usr_loner"; // in no group at all

let h: Harness;
let tick: number;
let flat: Group;
let lunch: Group;
let elsewhere: Group;

beforeEach(() => {
  tick = 0;
  // Each write a second after the last, so "oldest first" is well defined.
  h = createHarness({ deps: { now: () => new Date(NOW.getTime() + (tick += 1) * 1000) } });
  flat = newGroup("Flat 4B");
  lunch = newGroup("Lunch club");
  elsewhere = newGroup("Another flat");
  h.grant(RAHUL, flat, "builder");
  h.grant(ANU, flat, "owner");
  h.grant(DEV, flat, "builder");
  h.grant(KIRAN, lunch, "owner");
  h.grant(OUTSIDER, elsewhere, "owner");
  h.profile(RAHUL, { displayName: "Rahul", email: "rahul@example.com" });
  h.profile(ANU, { displayName: "Anu", email: "anu@example.com" });
  h.profile(DEV, { displayName: null, email: "dev.patel@example.com" });
  h.profile(KIRAN, { displayName: "Kiran", email: "kiran@example.com" });
});

afterEach(() => h.close());

async function call<T>(method: string, url: string, as: string | null, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}) });
  return { status: res.status, body: await envelope<T>(res) };
}

const me = (rest: string) => `/v1/kitchen/me/${rest}`;
const groupPath = (g: Group, rest: string) => `/v1/organizations/${g.publicId}/kitchen/${rest}`;

async function inbox(as: string): Promise<InboxResponse> {
  const res = await call<InboxResponse>("GET", me("inbox"), as);
  expect(res.status).toBe(200);
  return res.body.data;
}

const ofKind = <K extends InboxItem["kind"]>(data: InboxResponse, kind: K) =>
  data.items.filter((i): i is Extract<InboxItem, { kind: K }> => i.kind === kind);

/** A dish of `priceMinor` worth of rice, cooked by `cook`; shared with `g` (claims or assigned) or just for them. */
async function cook(
  as: string,
  g: Group | null,
  opts: { splitMode?: "claims" | "assign"; portionsHalf?: number; priceMinor?: number; name?: string } = {},
): Promise<KitchenDish> {
  const res = await call<DishResponse>("POST", me("dishes"), as, {
    name: opts.name ?? "Egg fried rice",
    orgId: g?.publicId ?? null,
    portionsHalf: opts.portionsHalf ?? 8,
    splitMode: opts.splitMode ?? (g ? "claims" : "assign"),
    newItems: [{ name: "Rice", quantity: "1", unit: "kg", priceMinor: opts.priceMinor ?? 2000 }],
  });
  expect(res.status).toBe(201);
  return res.body.data.dish;
}

async function myItem(as: string, body: Record<string, unknown>): Promise<KitchenItem> {
  const res = await call<KitchenItemResponse>("POST", me("items"), as, { category: "Dairy", quantity: "1", unit: "L", priceMinor: 6000, ...body });
  expect(res.status).toBe(201);
  return res.body.data.item;
}

async function groupItem(as: string, g: Group, body: Record<string, unknown>): Promise<KitchenItem> {
  const res = await call<KitchenItemResponse>("POST", groupPath(g, "items"), as, { category: "Veg", quantity: "1", unit: "kg", priceMinor: 4000, ...body });
  expect(res.status).toBe(201);
  return res.body.data.item;
}

// ── The route ──────────────────────────────────────────────

describe("GET /v1/kitchen/me/inbox", () => {
  it("is empty, with every count at zero, for someone with nothing to do", async () => {
    expect(await inbox(LONER)).toEqual({
      items: [],
      counts: { total: 0, claim_dish: 0, finalize_dish: 0, use_soon: 0, payment_due: 0, flag: 0 },
      // The asks the caller answers (PN-8).
      asks: [],
      // Dishes of theirs to split with a group (CM-8).
      splitReminders: [],
    });
    expect(await inbox(RAHUL)).toEqual({
      items: [],
      counts: { total: 0, claim_dish: 0, finalize_dish: 0, use_soon: 0, payment_due: 0, flag: 0 },
      asks: [],
      splitReminders: [],
    });
  });

  it("needs an actor, and only GET", async () => {
    expect((await call("GET", me("inbox"), null)).status).toBe(401);
    expect((await call("POST", me("inbox"), RAHUL, {})).status).toBe(405);
  });

  it("is a 503 when membership cannot say which groups the caller is in", async () => {
    h.failGroups = true;
    const res = await call("GET", me("inbox"), RAHUL);
    expect(res.status).toBe(503);
  });

  it("still answers when identity cannot be read, without names", async () => {
    await cook(ANU, flat);
    h.failIdentity = true;
    const [claim] = ofKind(await inbox(RAHUL), "claim_dish");
    expect(claim!.dish.cookName).toBeNull();
  });

  it("reports its phases in Server-Timing", async () => {
    const res = await h.call("GET", me("inbox"), { as: RAHUL });
    const timing = res.headers.get("server-timing") ?? "";
    for (const phase of ["groups", "dishes", "items", "total"]) expect(timing).toContain(phase);
  });
});

// ── claim_dish ─────────────────────────────────────────────

describe("claim_dish", () => {
  it("offers a dish open for claims to the group's members who can claim, with what the card needs", async () => {
    const dish = await cook(ANU, flat, { priceMinor: 2000, portionsHalf: 8 });
    const data = await inbox(RAHUL);
    expect(ofKind(data, "claim_dish")).toEqual<ClaimDishInboxItem[]>([
      {
        kind: "claim_dish",
        dish: {
          id: dish.id,
          orgId: flat.publicId,
          groupName: "Flat 4B",
          groupSlug: flat.slug,
          name: "Egg fried rice",
          cook: ANU,
          cookName: "Anu",
          state: "open",
          splitMode: "claims",
          portionsHalf: 8,
          claimedHalf: 0,
          unclaimedHalf: 8,
          perPortionMinor: 500,
          totalMinor: 2000,
          currency: "INR",
          cookedAt: dish.cookedAt,
        },
      },
    ]);
    expect(data.counts.claim_dish).toBe(1);
    expect(ofKind(await inbox(DEV), "claim_dish")).toHaveLength(1);
  });

  it("is not offered to its cook, nor to a viewer, nor outside the group", async () => {
    await cook(ANU, flat);
    expect(ofKind(await inbox(ANU), "claim_dish")).toEqual([]);
    expect(ofKind(await inbox(VIEWER), "claim_dish")).toEqual([]);
    expect(ofKind(await inbox(KIRAN), "claim_dish")).toEqual([]);
    expect(ofKind(await inbox(OUTSIDER), "claim_dish")).toEqual([]);
  });

  it("is not offered in a group where the caller only views, or one they are not in", async () => {
    await cook(KIRAN, lunch);
    await cook(OUTSIDER, elsewhere);
    expect(ofKind(await inbox(RAHUL), "claim_dish")).toEqual([]);
  });

  it("goes once the caller has claimed, and when nothing is left to claim", async () => {
    const dish = await cook(ANU, flat, { portionsHalf: 4 });
    expect((await call("PUT", groupPath(flat, `dishes/${dish.id}/claims/me`), RAHUL, { portionsHalf: 2 })).status).toBe(200);
    expect(ofKind(await inbox(RAHUL), "claim_dish")).toEqual([]);
    const [forDev] = ofKind(await inbox(DEV), "claim_dish");
    expect(forDev!.dish).toMatchObject({ claimedHalf: 2, unclaimedHalf: 2 });

    // Anu takes the rest: nothing left for Dev to claim.
    expect((await call("PUT", groupPath(flat, `dishes/${dish.id}/claims/me`), ANU, { portionsHalf: 2 })).status).toBe(200);
    expect(ofKind(await inbox(DEV), "claim_dish")).toEqual([]);
  });

  it("goes when the dish is finalized or canceled", async () => {
    const finalized = await cook(ANU, flat, { name: "Dal" });
    const canceled = await cook(ANU, flat, { name: "Soup" });
    expect(ofKind(await inbox(RAHUL), "claim_dish").map((i) => i.dish.id).sort()).toEqual([finalized.id, canceled.id].sort());
    expect((await call("POST", me(`dishes/${finalized.id}/finalize`), ANU)).status).toBe(200);
    expect((await call("POST", me(`dishes/${canceled.id}/cancel`), ANU)).status).toBe(200);
    expect(ofKind(await inbox(RAHUL), "claim_dish")).toEqual([]);
  });

  it("goes when the caller leaves the group", async () => {
    await cook(ANU, flat);
    h.revoke(RAHUL, flat);
    expect(ofKind(await inbox(RAHUL), "claim_dish")).toEqual([]);
  });

  it("prices a portion with the engine's split of the total", () => {
    expect(perPortionMinor(21100, 8)).toBe(5275); // design.md §3: ₹211.00 for 4 portions
    expect(perPortionMinor(1000, 3)).toBe(667); // 1½ portions: two thirds of the total, largest remainder
    expect(perPortionMinor(1000, 2)).toBe(1000);
    expect(perPortionMinor(300, 1)).toBe(600); // half a portion: a whole one would cost twice as much
    expect(perPortionMinor(0, 4)).toBe(0);
  });
});

// ── finalize_dish ──────────────────────────────────────────

describe("finalize_dish", () => {
  it("asks the cook to finalize their open and draft dishes, and one just for them", async () => {
    const open = await cook(RAHUL, flat, { name: "Biryani" });
    const assigned = await cook(RAHUL, flat, { splitMode: "assign", name: "Pulao" });
    const solo = await cook(RAHUL, null, { name: "Maggi" });
    const items = ofKind(await inbox(RAHUL), "finalize_dish");
    expect(items.map((i) => [i.dish.id, i.dish.state, i.dish.orgId])).toEqual([
      [open.id, "open", flat.publicId],
      [assigned.id, "draft", flat.publicId],
      [solo.id, "draft", null],
    ]);
    expect(items[0]!.dish).toMatchObject({ cook: RAHUL, cookName: "Rahul", groupName: "Flat 4B", splitMode: "claims" });
    expect(items[2]!.dish).toMatchObject({ groupName: null, groupSlug: null, splitMode: "assign" });
    // Nobody else is asked to finalize them.
    expect(ofKind(await inbox(ANU), "finalize_dish")).toEqual([]);
  });

  it("says how much has been claimed", async () => {
    const dish = await cook(RAHUL, flat, { portionsHalf: 6, priceMinor: 3000 });
    await call("PUT", groupPath(flat, `dishes/${dish.id}/claims/me`), ANU, { portionsHalf: 3 });
    const [item] = ofKind(await inbox(RAHUL), "finalize_dish");
    expect(item!.dish).toMatchObject({ portionsHalf: 6, claimedHalf: 3, unclaimedHalf: 3, totalMinor: 3000, perPortionMinor: 1000 });
  });

  it("goes once finalized or canceled", async () => {
    const a = await cook(RAHUL, flat, { name: "A" });
    const b = await cook(RAHUL, null, { name: "B" });
    const c = await cook(RAHUL, flat, { splitMode: "assign", name: "C" });
    expect((await call("POST", me(`dishes/${a.id}/finalize`), RAHUL)).status).toBe(200);
    expect((await call("POST", me(`dishes/${b.id}/finalize`), RAHUL)).status).toBe(200);
    expect((await call("POST", me(`dishes/${c.id}/cancel`), RAHUL)).status).toBe(200);
    expect(ofKind(await inbox(RAHUL), "finalize_dish")).toEqual([]);
  });

  it("is not offered once the cook can no longer finalize there: made a viewer, or gone from the group", async () => {
    await cook(RAHUL, flat);
    h.revoke(RAHUL, flat);
    expect(ofKind(await inbox(RAHUL), "finalize_dish")).toEqual([]);
    h.revoke(RAHUL, flat);
    expect(ofKind(await inbox(RAHUL), "finalize_dish")).toEqual([]);
  });

  it("finalizes only the roles the policy engine grants kitchen.dish.finalize", () => {
    for (const role of ["owner", "admin", "builder", "viewer", "billing_admin"] as OrganizationRole[]) {
      const decision = authorize({
        subject: { type: "user", id: "usr_x" },
        action: "kitchen.dish.finalize",
        resource: { kind: "organization", orgId: "org" },
        context: { memberships: [{ kind: "role_assignment", role, scope: { kind: "organization", orgId: "org" } }] },
      });
      expect([role, FINALIZE_ROLES.has(role)]).toEqual([role, decision.allow]);
    }
  });
});

// ── use_soon ───────────────────────────────────────────────

describe("use_soon", () => {
  it("lists items the caller may use within two days of their use-by date, with what the card needs", async () => {
    const milk = await myItem(RAHUL, { name: "Milk", expiresOn: day(1) });
    const tomatoes = await groupItem(ANU, flat, { name: "Tomatoes", expiresOn: day(0) });
    const items = ofKind(await inbox(RAHUL), "use_soon");
    expect(items).toEqual<UseSoonInboxItem[]>([
      {
        kind: "use_soon",
        item: {
          id: tomatoes.id,
          ref: `org:${flat.publicId}:${tomatoes.id}`,
          name: "Tomatoes",
          pantry: { kind: "group", orgId: flat.publicId, slug: flat.slug, name: "Flat 4B" },
          orgId: flat.publicId,
          qtyLeftMilli: 1_000_000,
          quantity: 1,
          unit: "kg",
          expiresOn: TODAY,
          daysToUseBy: 0,
          canUse: true,
        },
        usual: null,
      },
      {
        kind: "use_soon",
        item: {
          id: milk.id,
          ref: `me:${milk.id}`,
          name: "Milk",
          pantry: { kind: "personal", name: "My pantry" },
          orgId: null,
          qtyLeftMilli: 1_000_000,
          quantity: 1,
          unit: "L",
          expiresOn: day(1),
          daysToUseBy: 1,
          canUse: true,
        },
        usual: null,
      },
    ]);
  });

  it("covers two days back to two days ahead, and nothing without a date", async () => {
    for (const offset of [-3, -2, -1, 0, 1, 2, 3]) await myItem(RAHUL, { name: `Day ${offset}`, expiresOn: day(offset) });
    await myItem(RAHUL, { name: "Rice", expiresOn: null });
    const items = ofKind(await inbox(RAHUL), "use_soon");
    expect(items.map((i) => i.item.name)).toEqual(["Day -2", "Day -1", "Day 0", "Day 1", "Day 2"]);
    expect(items.map((i) => i.item.daysToUseBy)).toEqual([-2, -1, 0, 1, 2]);
  });

  it("leaves out items the caller may not use: a group they only view, a group they are not in, someone else's pantry", async () => {
    await groupItem(KIRAN, lunch, { name: "Paneer", expiresOn: day(0) });
    await groupItem(OUTSIDER, elsewhere, { name: "Curd", expiresOn: day(0) });
    await myItem(ANU, { name: "Anu's milk", expiresOn: day(0) });
    expect(ofKind(await inbox(RAHUL), "use_soon")).toEqual([]);
    // A viewer of Flat 4B is not offered its items either.
    await groupItem(ANU, flat, { name: "Spinach", expiresOn: day(0) });
    expect(ofKind(await inbox(VIEWER), "use_soon")).toEqual([]);
    expect(ofKind(await inbox(RAHUL), "use_soon").map((i) => i.item.name)).toEqual(["Spinach"]);
  });

  it("drops an item once it is used up, and keeps one with something left", async () => {
    const milk = await myItem(RAHUL, { name: "Milk", expiresOn: day(1) });
    const curd = await myItem(RAHUL, { name: "Curd", expiresOn: day(1) });
    expect((await call("POST", me(`items/${milk.id}/uses`), RAHUL, { quantity: "1", unit: "L" })).status).toBe(201);
    expect((await call("POST", me(`items/${curd.id}/uses`), RAHUL, { quantity: "250", unit: "ml" })).status).toBe(201);
    const items = ofKind(await inbox(RAHUL), "use_soon");
    expect(items.map((i) => i.item.name)).toEqual(["Curd"]);
    expect(items[0]!.item).toMatchObject({ qtyLeftMilli: 750_000, quantity: 0.75, unit: "L" });
  });

  it("carries the caller's usual amount, as they last logged it", async () => {
    const curd = await myItem(RAHUL, { name: "Curd", expiresOn: day(2) });
    await call("POST", me(`items/${curd.id}/uses`), RAHUL, { quantity: "200", unit: "ml" });
    const tomatoes = await groupItem(ANU, flat, { name: "Tomatoes", expiresOn: day(2) });
    await call("POST", groupPath(flat, `items/${tomatoes.id}/uses`), RAHUL, { quantity: "250", unit: "g" });
    const items = ofKind(await inbox(RAHUL), "use_soon");
    expect(Object.fromEntries(items.map((i) => [i.item.name, i.usual]))).toEqual({
      Curd: { quantity: 200, unit: "ml", qtyMilli: 200_000 },
      Tomatoes: { quantity: 250, unit: "g", qtyMilli: 250_000 },
    });
    // Anu used none of them: no usual for her.
    expect(ofKind(await inbox(ANU), "use_soon").map((i) => i.usual)).toEqual([null]);
  });

  it(`lists at most ${INBOX_USE_SOON_MAX}, soonest first`, async () => {
    for (let i = 0; i < INBOX_USE_SOON_MAX + 3; i++) {
      await myItem(RAHUL, { name: `Item ${String(i).padStart(2, "0")}`, expiresOn: day(2 - (i % 5)) });
    }
    const items = ofKind(await inbox(RAHUL), "use_soon");
    expect(items).toHaveLength(INBOX_USE_SOON_MAX);
    const dates = items.map((i) => i.item.expiresOn);
    expect([...dates].sort()).toEqual(dates);
    expect(dates[0]).toBe(day(-2));
  });
});

// ── Order, counts and reads ────────────────────────────────

describe("the whole inbox", () => {
  /** One of everything for Rahul: two dishes he could claim, one of his own and three items. */
  async function everything(): Promise<void> {
    await myItem(RAHUL, { name: "Bread", expiresOn: day(2) });
    await cook(ANU, flat, { name: "Older dish" });
    await cook(DEV, flat, { name: "Newer dish" });
    await cook(RAHUL, null, { name: "My lunch" });
    await myItem(RAHUL, { name: "Curd", expiresOn: day(-1) });
    await groupItem(ANU, flat, { name: "Spinach", expiresOn: day(0) });
  }

  it("puts the most urgent first: food going off now, dishes to claim, your dishes, food going off soon", async () => {
    await everything();
    const data = await inbox(RAHUL);
    const label = (i: InboxItem): string => {
      switch (i.kind) {
        case "use_soon":
          return `use_soon:${i.item.name}`;
        case "claim_dish":
        case "finalize_dish":
          return `${i.kind}:${i.dish.name}`;
        case "payment_due":
          return `payment_due:${i.toSubjectId}`;
        case "flag":
          return `flag:${i.title}`;
      }
    };
    expect(data.items.map(label)).toEqual([
      "use_soon:Curd", // expired yesterday
      "use_soon:Spinach", // use by today
      "claim_dish:Older dish", // oldest first
      "claim_dish:Newer dish",
      "finalize_dish:My lunch",
      "use_soon:Bread", // in two days
    ]);
    expect(data.counts).toEqual({ total: 6, claim_dish: 2, finalize_dish: 1, use_soon: 3, payment_due: 0, flag: 0 });
  });

  it("reads a bounded number of times however much there is: one membership hop, a fixed number of D1 reads whatever the number of groups, one names lookup", async () => {
    // Count every statement the worker prepares on D1.
    const real = h.env.PLATFORM_DB!;
    let statements = 0;
    (h.env as { PLATFORM_DB?: D1Database }).PLATFORM_DB = {
      prepare(query: string) {
        // Kitchen links (SX-4) are read beside the roster, not counted here.
        if (!query.includes("kitchen_spliteco_groups")) statements += 1;
        return real.prepare(query);
      },
      batch: (s: D1PreparedStatement[]) => real.batch(s),
    } as unknown as D1Database;
    const measure = async (): Promise<{ statements: number; groups: number; rosters: number; identity: number }> => {
      const before = { statements, groups: h.groupsCalls, rosters: h.rosterCalls, identity: h.identityCalls };
      await inbox(RAHUL);
      return {
        statements: statements - before.statements,
        groups: h.groupsCalls - before.groups,
        rosters: h.rosterCalls - before.rosters,
        identity: h.identityCalls - before.identity,
      };
    };

    await everything();
    const few = await measure();
    // Rahul is in two groups (Flat 4B, the Lunch club): the dishes, items and usuals, and the asks he answers (PN-8).
    expect(few).toEqual({ statements: 9, groups: 1, rosters: 0, identity: 1 });

    // Much more of everything, in the same two groups: the same reads.
    for (let i = 0; i < 6; i++) {
      await myItem(RAHUL, { name: `Extra ${i}`, expiresOn: day(i % 3) });
      await cook(ANU, flat, { name: `Dish ${i}` });
      await cook(RAHUL, null, { name: `Snack ${i}` });
    }
    expect(await measure()).toEqual(few);

    // A third group reads nothing more: there is no ledger read per group (SX-2).
    const third = newGroup("Third");
    h.grant(RAHUL, third, "builder");
    expect((await measure()).statements).toBe(few.statements);
  });
});

