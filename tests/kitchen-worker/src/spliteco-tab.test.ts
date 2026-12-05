// The SplitEco tab's reads (cookpool-shared-kitchen KS-9): the kitchen's
// Cookpool-made expenses from SplitEco, named from the group, and the group's
// UPI IDs for Pay UPI. No settle route: partner tokens cannot record payments.

import type { KitchenPaymentHandlesResponse, KitchenSplitecoActivityResponse } from "@saas/contracts/kitchen";
import { createHarness, envelope, newGroup, subOf, type Envelope, type FakeSplitecoExpense, type Group, type Harness } from "./harness.js";

const RAHUL = "usr_rahul";
const ANU = "usr_anu";

let h: Harness;
let flat: Group;

beforeEach(async () => {
  h = createHarness();
  flat = newGroup("Flat 4B");
  h.grant(RAHUL, flat, "builder");
  h.grant(ANU, flat, "owner");
  // The first read links the kitchen to its SplitEco group, with both in it.
  await h.call("GET", `/v1/organizations/${flat.publicId}/kitchen/spliteco/balances`, { as: ANU });
});

afterEach(() => h.close());

async function call<T>(path: string, as: string): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call("GET", `/v1/organizations/${flat.publicId}/kitchen/spliteco/${path}`, { as });
  return { status: res.status, body: await envelope<T>(res) };
}

function expense(over: Partial<FakeSplitecoExpense>): FakeSplitecoExpense {
  return {
    id: `exp_${Math.random().toString(36).slice(2)}`, groupId: h.splitecoGroup(flat)!.id, description: "Used 200 g Paneer", currency: "INR",
    amountCents: 8000, splitMethod: "itemized", status: "finalized", payers: [{ userId: subOf(ANU), paidCents: 8000 }],
    participants: [{ userId: subOf(RAHUL), items: [{ label: "Paneer", amountCents: 8000 }] }], notes: null, source: "cookpool",
    sourceRef: null, createdBy: subOf(ANU), updatedAt: "2026-12-01T10:00:00.000Z", updatedBy: null, deletedAt: null, ...over,
  } as FakeSplitecoExpense;
}

describe("the SplitEco tab's activity", () => {
  it("is the group's Cookpool expenses, newest first, with who paid and who used", async () => {
    const group = h.splitecoGroup(flat)!;
    for (const m of group.members) m.displayName = m.userId === subOf(ANU) ? "Anu" : "Rahul";
    h.splitecoExpenses.push(
      expense({ id: "exp_old", expenseDate: "2026-11-28" }),
      expense({ id: "exp_new", description: "Dal tadka", expenseDate: "2026-12-03", payers: [{ userId: subOf(RAHUL), paidCents: 30000 }], amountCents: 30000,
        participants: [{ userId: subOf(RAHUL), items: [{ label: "x", amountCents: 10000 }] }, { userId: subOf(ANU), items: [{ label: "x", amountCents: 20000 }] }] }),
      expense({ id: "exp_gone", deletedAt: "2026-12-02T00:00:00.000Z" }),
      expense({ id: "exp_theirs", source: "spliteco" }),
    );
    const res = await call<KitchenSplitecoActivityResponse>("activity", RAHUL);
    expect(res.status).toBe(200);
    expect(res.body.data.me).toBe(subOf(RAHUL));
    expect(res.body.data.activity.map((a) => a.id)).toEqual(["exp_new", "exp_old"]);
    expect(res.body.data.activity[0]).toEqual({
      id: "exp_new", title: "Dal tadka", date: "2026-12-03", currency: "INR", amountMinor: 30000,
      paidBy: [{ splitecoUserId: subOf(RAHUL), displayName: "Rahul", amountMinor: 30000 }],
      usedBy: [
        { splitecoUserId: subOf(ANU), displayName: "Anu", amountMinor: 20000 },
        { splitecoUserId: subOf(RAHUL), displayName: "Rahul", amountMinor: 10000 },
      ],
    });
    expect(h.splitecoRequests.some((r) => r.as === RAHUL && r.method === "GET" && r.path.endsWith("/expenses"))).toBe(true);
  });

  it("answers 503 when SplitEco can't be reached, and is only for people in the kitchen", async () => {
    expect((await call("activity", "usr_stranger")).status).toBe(404);
    h.splitecoExpensesDown = true;
    expect((await call("activity", RAHUL)).status).toBe(503);
  });
});

describe("the SplitEco tab's payment handles", () => {
  it("are SplitEco's UPI IDs for the group's members only", async () => {
    h.splitecoPaymentHandles = {
      handles: [
        { userId: subOf(ANU), upiId: "anu@okaxis", updatedAt: "2026-12-01" },
        { userId: "usr_spliteco_outsider", upiId: "x@ybl", updatedAt: "2026-12-01" },
        { userId: subOf(RAHUL), upiId: "  ", updatedAt: "2026-12-01" },
      ],
    };
    const res = await call<KitchenPaymentHandlesResponse>("payment-handles", RAHUL);
    expect(res.status).toBe(200);
    expect(res.body.data.handles).toEqual([{ splitecoUserId: subOf(ANU), upiId: "anu@okaxis" }]);
  });

  it("answer 503 when SplitEco can't be reached, and are only for people in the kitchen", async () => {
    expect((await call("payment-handles", "usr_stranger")).status).toBe(404);
    h.splitecoPaymentHandles = { status: 503 };
    expect((await call("payment-handles", RAHUL)).status).toBe(503);
  });

  it("have no settle route: partner tokens cannot record payments", async () => {
    const res = await h.call("POST", `/v1/organizations/${flat.publicId}/kitchen/spliteco/settle`, { as: RAHUL, body: {} });
    expect(res.status).toBe(404);
  });
});
