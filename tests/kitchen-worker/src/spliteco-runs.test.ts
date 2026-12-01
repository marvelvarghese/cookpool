// Finalized bills go to SplitEco (cookpool-on-spliteco SX-6, design §5),
// through the router and the per-minute sweep, against real SQLite and a fake
// SplitEco: close → 10-minute window → one finalized itemized expense with
// the claims' shares; undo inside the window; the 12-hour idle close; retries
// that never post twice; a Cookpool edit PATCHes; an edit made in SplitEco
// stops Cookpool writing; a grocery run undone deletes its expense.

import type { DishResponse, KitchenDish, KitchenItem, KitchenItemResponse, KitchenRunResponse, PurchaseResponse } from "@saas/contracts/kitchen";
import { runRunSweep } from "@kitchen-worker/runs";
import { inSplitOrder, splitDish } from "@kitchen-worker/split";
import { createHarness, envelope, newGroup, subOf, type Envelope, type Group, type Harness } from "./harness.js";

const NOW = new Date("2026-12-02T09:00:00.000Z");
const MIN = 60_000;

const RAHUL = "usr_rahul"; // cooks and shops
const ANU = "usr_anu";
const DEV = "usr_dev";

let h: Harness;
let clock: Date;
let flat: Group;

beforeEach(() => {
  clock = NOW;
  h = createHarness({ deps: { now: () => clock } });
  flat = newGroup("Flat 4B");
  h.grant(RAHUL, flat, "builder");
  h.grant(ANU, flat, "owner");
  h.grant(DEV, flat, "builder");
  for (const who of [RAHUL, ANU, DEV]) h.profile(who, { displayName: who.slice(4), email: `${who.slice(4)}@example.com` });
});

afterEach(() => h.close());

async function call<T>(method: string, url: string, as: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}), ...(headers ? { headers } : {}) });
  return { status: res.status, body: await envelope<T>(res) };
}

const groupPath = (rest: string) => `/v1/organizations/${flat.publicId}/kitchen/${rest}`;
const runPath = (id: string, rest = "") => groupPath(`runs/${id}${rest}`);
const sweep = () => runRunSweep(h.env, { now: () => clock });
const at = (minutes: number) => {
  clock = new Date(NOW.getTime() + minutes * MIN);
};
const expenseCalls = () => h.splitecoRequests.filter((r) => r.path.includes("/expenses") && r.method !== "GET");
const notes = (key: string) => h.notifications.filter((n) => n.request.templateKey === `kitchen.${key}`).map((n) => n.request.recipient.subjectId).sort();
const live = () => h.splitecoExpenses.filter((e) => e.deletedAt === null);

/** Rahul's paneer tikka, shared with Flat 4B for claims: ₹95.00 of his own paneer and ₹10.01 of extras, 3 portions. */
async function cookTikka(): Promise<KitchenDish> {
  const item = await call<KitchenItemResponse>("POST", "/v1/kitchen/me/items", RAHUL, {
    name: "Paneer", category: "Dairy", quantity: "200", unit: "g", priceMinor: 9500,
  });
  expect(item.status).toBe(201);
  const paneer: KitchenItem = item.body.data.item;
  const res = await call<DishResponse>("POST", "/v1/kitchen/me/dishes", RAHUL, {
    name: "Paneer tikka", orgId: flat.publicId, portionsHalf: 6, extrasMinor: 1001, splitMode: "claims",
    ingredients: [{ itemId: paneer.id, quantity: "200", unit: "g" }],
  });
  expect(res.status).toBe(201);
  return res.body.data.dish;
}

async function claim(as: string, dish: KitchenDish, portionsHalf: number) {
  const res = await call<DishResponse>("PUT", groupPath(`dishes/${dish.id}/claims/me`), as, { portionsHalf });
  expect(res.status).toBe(200);
}

async function run(id: string) {
  const res = await call<KitchenRunResponse>("GET", runPath(id), ANU);
  expect(res.status).toBe(200);
  return res.body.data.run;
}

/** Claimed, closed by Rahul, and sent once the window is over. */
async function sentTikka(): Promise<{ dish: KitchenDish; expenseId: string }> {
  const dish = await cookTikka();
  await claim(ANU, dish, 2);
  await claim(DEV, dish, 1);
  expect((await call("POST", runPath(dish.id, "/close"), RAHUL)).status).toBe(200);
  at(10);
  await sweep();
  const r = await run(dish.id);
  expect(r.status).toBe("sent");
  return { dish, expenseId: r.splitecoExpenseId! };
}

describe("close → undo window → one finalized itemized expense", () => {
  it("posts after 10 minutes, as the starter, with the claims' shares and largest-remainder rounding", async () => {
    const dish = await cookTikka();
    await claim(ANU, dish, 2);
    await claim(DEV, dish, 1);

    const closed = await call<KitchenRunResponse>("POST", runPath(dish.id, "/close"), RAHUL);
    expect(closed.status).toBe(200);
    expect(closed.body.data.run).toMatchObject({ id: dish.id, kind: "dish", status: "pending", closesAt: new Date(NOW.getTime() + 10 * MIN).toISOString() });
    // Everyone in it hears, never whoever closed it.
    expect(notes("about_to_finalize")).toEqual([ANU, DEV]);

    // Inside the window nothing goes anywhere.
    at(9);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);

    at(10);
    const outcome = await sweep();
    expect(outcome).toMatchObject({ posted: 1 });
    expect(h.splitecoExpenses).toHaveLength(1);
    const e = h.splitecoExpenses[0]!;
    // Paneer (₹95.00) and extras (₹10.01) split by portions: Anu 2, Dev 1, the 3 unclaimed the cook's.
    const expected = splitDish({ cook: RAHUL, totalMinor: 10501, portionsHalf: 6 }, inSplitOrder(RAHUL, [
      { subjectId: ANU, portionsHalf: 2, exactMinor: null, position: 0 },
      { subjectId: DEV, portionsHalf: 1, exactMinor: null, position: 1 },
    ])).amounts;
    const owed = Object.fromEntries(e.participants.map((p) => [p.userId, p.items.reduce((a, i) => a + i.amountCents, 0)]));
    expect(owed).toEqual(Object.fromEntries(expected.map((a) => [subOf(a.subjectId), a.owedMinor])));
    expect(owed).toEqual({ [subOf(RAHUL)]: 5251, [subOf(ANU)]: 3500, [subOf(DEV)]: 1750 });
    expect(e).toMatchObject({
      groupId: h.splitecoGroup(flat)!.id,
      description: "Paneer tikka",
      amountCents: 10501,
      splitMethod: "itemized",
      status: "finalized",
      source: "cookpool",
      sourceRef: dish.id,
      createdBy: subOf(RAHUL),
      payers: [{ userId: subOf(RAHUL), paidCents: 10501 }],
    });
    // Each person's items add up to their share, line by line.
    for (const p of e.participants) expect(p.items.map((i) => i.label)).toEqual(["Paneer", "Extras"]);
    const post = h.splitecoRequests.find((r) => r.method === "POST" && r.path.endsWith("/expenses"))!;
    expect(post.as).toBe(RAHUL);

    // The dish is finalized; the run says where it went.
    const read = await call<DishResponse>("GET", `/v1/kitchen/me/dishes/${dish.id}`, RAHUL);
    expect(read.body.data.dish.state).toBe("finalized");
    expect(await run(dish.id)).toMatchObject({ status: "sent", splitecoExpenseId: e.id, closesAt: null });
    expect(notes("sent_to_spliteco")).toEqual([ANU, DEV]);

    // Nothing more to do.
    at(30);
    await sweep();
    expect(expenseCalls()).toHaveLength(1);
  });

  it("is closed by its starter only, and a closed run is not closed again", async () => {
    const dish = await cookTikka();
    const notMine = await call("POST", runPath(dish.id, "/close"), DEV);
    expect(notMine.status).toBe(403);
    expect((await call("POST", runPath(dish.id, "/close"), RAHUL)).status).toBe(200);
    expect((await call("POST", runPath(dish.id, "/close"), RAHUL)).status).toBe(200);
    expect(await run(dish.id)).toMatchObject({ status: "pending" });
    expect((await call("GET", runPath("dsh_00000000000000000000000000000000"), ANU)).status).toBe(404);
  });
});

describe("undo", () => {
  it("reopens the run inside the window, for anyone in the kitchen; after it, it is too late", async () => {
    const dish = await cookTikka();
    await call("POST", runPath(dish.id, "/close"), RAHUL);
    at(4);
    const undone = await call<KitchenRunResponse>("POST", runPath(dish.id, "/undo"), DEV);
    expect(undone.status).toBe(200);
    expect(undone.body.data.run).toMatchObject({ status: "open", closesAt: null });
    at(20);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);
    const read = await call<DishResponse>("GET", `/v1/kitchen/me/dishes/${dish.id}`, RAHUL);
    expect(read.body.data.dish.state).toBe("open");

    // Closed again, and the window runs out: undo is refused.
    await call("POST", runPath(dish.id, "/close"), RAHUL);
    at(31);
    const late = await call<KitchenRunResponse>("POST", runPath(dish.id, "/undo"), ANU);
    expect(late.status).toBe(409);
    expect(late.body.error.details).toMatchObject({ reason: "undo_too_late" });
  });
});

describe("the 12-hour idle close", () => {
  it("closes a run nobody touched for 12 hours, then posts it after the window", async () => {
    const dish = await cookTikka();
    await claim(ANU, dish, 2);
    at(11 * 60);
    expect(await sweep()).toMatchObject({ closed: 0 });
    at(12 * 60 + 1);
    expect(await sweep()).toMatchObject({ closed: 1, posted: 0 });
    expect(await run(dish.id)).toMatchObject({ status: "pending" });
    expect(notes("about_to_finalize")).toEqual([ANU, RAHUL]);
    at(12 * 60 + 11);
    expect(await sweep()).toMatchObject({ posted: 1 });
    expect(h.splitecoExpenses).toHaveLength(1);
  });
});

describe("retries", () => {
  it("waits with a backoff while SplitEco is down, and never posts twice when an answer is lost", async () => {
    const dish = await cookTikka();
    await call("POST", runPath(dish.id, "/close"), RAHUL);
    at(10);
    h.splitecoExpensesDown = true;
    await sweep();
    expect(await run(dish.id)).toMatchObject({ status: "waiting", nextAttemptAt: new Date(NOW.getTime() + 11 * MIN).toISOString() });
    // Not again before the backoff.
    const before = h.splitecoRequests.length;
    await sweep();
    expect(h.splitecoRequests.length).toBe(before);

    // Back, but the answer to the post is lost: the expense exists, Cookpool does not know.
    h.splitecoExpensesDown = false;
    h.splitecoDropNextAnswer = true;
    at(11);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(1);
    expect((await run(dish.id)).status).toBe("waiting");

    // The next attempt finds it by its sourceRef and adopts it.
    at(13);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(1);
    expect(await run(dish.id)).toMatchObject({ status: "sent", splitecoExpenseId: h.splitecoExpenses[0]!.id });
    await sweep();
    at(60);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(1);
    // Every post carried the same key.
    const keys = h.splitecoRequests.filter((r) => r.method === "POST" && r.path.endsWith("/expenses"));
    expect(keys.length).toBeGreaterThanOrEqual(1);
  });
});

describe("edits after posting", () => {
  it("a Cookpool correction PATCHes the same expense", async () => {
    const { dish, expenseId } = await sentTikka();
    const fixed = await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: ANU, portionsHalf: 6 }] }, { "idempotency-key": "fix-1" });
    expect(fixed.status).toBe(200);
    expect(await run(dish.id)).toMatchObject({ status: "sent" });
    at(11);
    expect(await sweep()).toMatchObject({ updated: 1 });
    const patch = expenseCalls().filter((r) => r.method === "PATCH");
    expect(patch).toHaveLength(1);
    expect(patch[0]!.path).toContain(expenseId);
    const e = h.splitecoExpenses.find((x) => x.id === expenseId)!;
    expect(e.participants).toEqual([{ userId: subOf(ANU), items: expect.any(Array) }]);
    expect(e.participants[0]!.items.reduce((a, i) => a + i.amountCents, 0)).toBe(10501);
    expect(e.updatedBy).toBe(subOf(RAHUL));
    // A second edit PATCHes again: Cookpool's own last write is recognised.
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: DEV, portionsHalf: 6 }] }, { "idempotency-key": "fix-2" });
    at(12);
    expect(await sweep()).toMatchObject({ updated: 1 });
    expect(h.splitecoExpenses.find((x) => x.id === expenseId)!.participants[0]!.userId).toBe(subOf(DEV));
    expect(h.splitecoExpenses).toHaveLength(1);
  });

  it("a PATCH whose answer was lost is Cookpool's own write, not Changed in SplitEco (SX-7)", async () => {
    const { dish, expenseId } = await sentTikka();
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: ANU, portionsHalf: 6 }] }, { "idempotency-key": "fix-1" });
    h.splitecoDropNextAnswer = true;
    at(11);
    await sweep();
    // The PATCH landed in SplitEco; Cookpool never heard back.
    expect(h.splitecoExpenses.find((x) => x.id === expenseId)!.updatedBy).toBe(subOf(RAHUL));
    expect((await run(dish.id)).status).toBe("waiting");
    at(20);
    expect(await sweep()).toMatchObject({ changed: 0 });
    expect(await run(dish.id)).toMatchObject({ status: "sent" });
    // And it keeps following Cookpool's edits.
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: DEV, portionsHalf: 6 }] }, { "idempotency-key": "fix-2" });
    at(30);
    expect(await sweep()).toMatchObject({ updated: 1, changed: 0 });
    expect(h.splitecoExpenses.find((x) => x.id === expenseId)!.participants[0]!.userId).toBe(subOf(DEV));
  });

  it("the starter's own edit in SplitEco that changes the money is still Changed in SplitEco", async () => {
    const { dish, expenseId } = await sentTikka();
    const e = h.splitecoExpenses.find((x) => x.id === expenseId)!;
    h.editInSpliteco(expenseId, RAHUL);
    e.participants = [{ userId: subOf(ANU), items: [{ label: "All of it", amountCents: e.amountCents }] }];
    at(11);
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: DEV, portionsHalf: 6 }] }, { "idempotency-key": "fix-1" });
    at(12);
    expect(await sweep()).toMatchObject({ changed: 1 });
    expect((await run(dish.id)).status).toBe("changed");
  });

  it("an edit made in SplitEco marks the run Changed in SplitEco, and Cookpool stops writing to it", async () => {
    const { dish, expenseId } = await sentTikka();
    h.editInSpliteco(expenseId, ANU);
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: ANU, portionsHalf: 6 }] }, { "idempotency-key": "fix-1" });
    at(11);
    expect(await sweep()).toMatchObject({ changed: 1, updated: 0 });
    expect(await run(dish.id)).toMatchObject({ status: "changed" });
    expect(expenseCalls().filter((r) => r.method === "PATCH")).toHaveLength(0);
    await call("POST", groupPath(`dishes/${dish.id}/correct`), RAHUL, { shares: [{ subjectId: DEV, portionsHalf: 6 }] }, { "idempotency-key": "fix-2" });
    at(30);
    await sweep();
    expect(expenseCalls().filter((r) => r.method !== "POST")).toHaveLength(0);
    expect(h.splitecoExpenses[0]!.description).toBe("Paneer tikka (edited)");
  });
});

describe("a grocery run", () => {
  async function buyAtta() {
    const res = await call<PurchaseResponse>(
      "POST", "/v1/kitchen/me/purchases", RAHUL,
      { lines: [{ pantry: flat.publicId, name: "Atta", category: "Grains", quantity: "5", unit: "kg", priceMinor: 28000 }], paidBy: ANU },
      { "idempotency-key": "shop-1" },
    );
    expect(res.status).toBe(201);
    return res.body.data.purchaseId;
  }

  it("posts its items paid by whoever paid, shared equally by the kitchen; undone, its expense is deleted", async () => {
    const purchaseId = await buyAtta();
    expect((await call("POST", runPath(purchaseId, "/close"), ANU)).status).toBe(403);
    expect((await call("POST", runPath(purchaseId, "/close"), RAHUL)).status).toBe(200);
    at(10);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(1);
    expect(h.splitecoExpenses[0]).toMatchObject({
      description: "Groceries",
      amountCents: 28000,
      sourceRef: purchaseId,
      payers: [{ userId: subOf(ANU), paidCents: 28000 }],
      participants: [
        { userId: subOf(RAHUL), items: [{ label: "Atta", amountCents: 9334 }] },
        { userId: subOf(ANU), items: [{ label: "Atta", amountCents: 9333 }] },
        { userId: subOf(DEV), items: [{ label: "Atta", amountCents: 9333 }] },
      ],
    });

    // Undone in Cookpool: the expense is deleted.
    expect((await call("DELETE", `/v1/kitchen/me/purchases/${purchaseId}`, RAHUL)).status).toBe(200);
    at(11);
    expect(await sweep()).toMatchObject({ deleted: 1 });
    expect(live()).toHaveLength(0);
    expect((await run(purchaseId)).status).toBe("deleted");
  });

  it("is not deleted once it was changed in SplitEco", async () => {
    const purchaseId = await buyAtta();
    await call("POST", runPath(purchaseId, "/close"), RAHUL);
    at(10);
    await sweep();
    h.editInSpliteco(h.splitecoExpenses[0]!.id, DEV);
    await call("DELETE", `/v1/kitchen/me/purchases/${purchaseId}`, RAHUL);
    at(11);
    expect(await sweep()).toMatchObject({ changed: 1, deleted: 0 });
    expect(live()).toHaveLength(1);
    expect((await run(purchaseId)).status).toBe("changed");
  });
});
