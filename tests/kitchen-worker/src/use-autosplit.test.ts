// A use of someone else's item goes to SplitEco (cookpool-shared-kitchen
// KS-4, design "Money rules"): one finalized expense `Used {amount} {name}`,
// paid by the buyer, owed by the user at used/total × price — through SX-6's
// undo window and sweep. Own items and personal pantries post nothing; undo
// (reversing the use) cancels it; an item running low joins the shopping
// list. Also the item's tag and Pantry category.

import { kitchenCategoryOf, type KitchenItem, type KitchenItemResponse, type StaplesResponse, type UseItemResponse } from "@saas/contracts/kitchen";
import { runRunSweep } from "@kitchen-worker/runs";
import { createHarness, envelope, newGroup, subOf, type Envelope, type Group, type Harness } from "./harness.js";

const NOW = new Date("2026-12-05T09:00:00.000Z");
const MIN = 60_000;

const RAHUL = "usr_rahul"; // uses
const ANU = "usr_anu"; // buys

let h: Harness;
let clock: Date;
let flat: Group;

beforeEach(() => {
  clock = NOW;
  h = createHarness({ deps: { now: () => clock } });
  flat = newGroup("Flat 4B");
  h.grant(RAHUL, flat, "builder");
  h.grant(ANU, flat, "owner");
  for (const who of [RAHUL, ANU]) h.profile(who, { displayName: who.slice(4), email: `${who.slice(4)}@example.com` });
});

afterEach(() => h.close());

async function call<T>(method: string, url: string, as: string, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}) });
  return { status: res.status, body: await envelope<T>(res) };
}

const groupPath = (rest: string) => `/v1/organizations/${flat.publicId}/kitchen/${rest}`;
const sweep = () => runRunSweep(h.env, { now: () => clock });
const at = (minutes: number) => {
  clock = new Date(NOW.getTime() + minutes * MIN);
};
const live = () => h.splitecoExpenses.filter((e) => e.deletedAt === null);

/** Anu's 1 L of milk for ₹64.00 in Flat 4B. */
async function anusMilk(extra: Record<string, unknown> = {}): Promise<KitchenItem> {
  const res = await call<KitchenItemResponse>("POST", groupPath("items"), ANU, {
    name: "Fresh Milk", category: "Dairy", quantity: "1000", unit: "ml", priceMinor: 6400, ...extra,
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.item;
}

async function use(item: KitchenItem, as: string, body: Record<string, unknown>) {
  const res = await call<UseItemResponse>("POST", groupPath(`items/${item.id}/uses`), as, body);
  expect(res.status).toBe(201);
  return res.body.data;
}

describe("using someone else's item", () => {
  it("owes the buyer used/total × price, posted after the undo window as one finalized expense", async () => {
    const milk = await anusMilk();
    const used = await use(milk, RAHUL, { quantity: "250", unit: "ml" });
    // ₹64 × 250/1000 = ₹16.00, owed to Anu.
    expect(used.autoSplit).toMatchObject({ splitAmount: 16, splitAmountMinor: 1600, owedTo: ANU, currency: "INR" });
    expect(used.autoSplit!.closesAt).toBe(new Date(NOW.getTime() + 10 * MIN).toISOString());
    expect(used.autoSplit!.runId).toBe(used.txn!.id);
    expect(used.addedToShopping).toBe(false);

    at(9);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);

    at(10);
    expect(await sweep()).toMatchObject({ posted: 1 });
    expect(live()).toHaveLength(1);
    expect(live()[0]).toMatchObject({
      description: "Used 250 ml Fresh Milk",
      amountCents: 1600,
      status: "finalized",
      source: "cookpool",
      sourceRef: used.txn!.id,
      createdBy: subOf(RAHUL),
      payers: [{ userId: subOf(ANU), paidCents: 1600 }],
      participants: [{ userId: subOf(RAHUL), items: [{ label: "Fresh Milk", amountCents: 1600 }] }],
    });

    // Posted once, whatever the later sweeps.
    at(30);
    await sweep();
    expect(live()).toHaveLength(1);
  });

  it("rounds a share to the paisa, and takes a cup of something weighed as 150 g", async () => {
    const rice = await call<KitchenItemResponse>("POST", groupPath("items"), ANU, {
      name: "Basmati Rice", category: "Grains", quantity: "1", unit: "kg", priceMinor: 16500,
    });
    const used = await use(rice.body.data.item, RAHUL, { quantity: "1", unit: "cup" });
    // ₹165 × 150/1000 = ₹24.75.
    expect(used.item.qtyLeftMilli).toBe(850_000);
    expect(used.autoSplit).toMatchObject({ splitAmount: 24.75, owedTo: ANU });
  });

  it("posts nothing for your own item", async () => {
    const milk = await anusMilk();
    const used = await use(milk, ANU, { quantity: "100", unit: "ml" });
    expect(used.autoSplit).toBeNull();
    at(20);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);
  });

  it("posts nothing in a personal pantry", async () => {
    const item = await call<KitchenItemResponse>("POST", "/v1/kitchen/me/items", RAHUL, {
      name: "Oats", category: "Grains", quantity: "500", unit: "g", priceMinor: 9500,
    });
    const res = await call<UseItemResponse>("POST", `/v1/kitchen/me/items/${item.body.data.item.id}/uses`, RAHUL, { quantity: "100", unit: "g" });
    expect(res.status).toBe(201);
    expect(res.body.data.autoSplit ?? null).toBeNull();
    at(20);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);
  });

  it("is never sent when the use is undone inside the window, and is deleted when undone after", async () => {
    const milk = await anusMilk();
    const first = await use(milk, RAHUL, { quantity: "100", unit: "ml" });
    at(3);
    expect((await call("POST", groupPath(`txns/${first.txn!.id}/reverse`), RAHUL)).status).toBe(201);
    at(20);
    await sweep();
    expect(h.splitecoExpenses).toHaveLength(0);

    const second = await use(milk, RAHUL, { quantity: "100", unit: "ml" });
    at(31);
    await sweep();
    expect(live()).toHaveLength(1);
    expect((await call("POST", groupPath(`txns/${second.txn!.id}/reverse`), RAHUL)).status).toBe(201);
    at(32);
    expect(await sweep()).toMatchObject({ deleted: 1 });
    expect(live()).toHaveLength(0);
  });
});

describe("running low", () => {
  it("adds the item to the kitchen's shopping list once, with its last price", async () => {
    const milk = await anusMilk();
    expect((await use(milk, RAHUL, { quantity: "700", unit: "ml" })).addedToShopping).toBe(false);
    expect((await use(milk, RAHUL, { quantity: "150", unit: "ml" })).addedToShopping).toBe(true);
    expect((await use(milk, RAHUL, { quantity: "50", unit: "ml" })).addedToShopping).toBe(false);
    const list = await call<StaplesResponse>("GET", groupPath("staples"), ANU);
    expect(list.status).toBe(200);
    const lines = JSON.stringify(list.body.data);
    expect(lines.match(/Running low in pantry/g)).toHaveLength(1);
    expect(lines).toContain('"lastPriceMinor":6400');
  });
});

describe("tags and categories", () => {
  it("stores a tag, clears it, refuses one not in the list, and files the item under a Pantry chip", async () => {
    const milk = await anusMilk({ tag: "Breakfast", note: "For chai" });
    expect(milk).toMatchObject({ tag: "Breakfast", note: "For chai", kitchenCategory: "Dairy & Eggs" });
    const cleared = await call<KitchenItemResponse>("PATCH", groupPath(`items/${milk.id}`), ANU, { tag: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.item.tag).toBeNull();
    const bad = await call("POST", groupPath("items"), ANU, { name: "X", category: "Pantry", quantity: "1", unit: "pcs", priceMinor: 1, tag: "Lunch" });
    expect(bad.status).toBe(422);
  });

  it("reads the category from the name when it is not one of the chips", () => {
    expect(kitchenCategoryOf("Organic Eggs", "Misc")).toBe("Dairy & Eggs");
    expect(kitchenCategoryOf("Almond Butter", "")).toBe("Pantry");
    expect(kitchenCategoryOf("Olive Oil", "Other")).toBe("Pantry");
    expect(kitchenCategoryOf("Boiled eggs", "Other")).toBe("Dairy & Eggs");
    expect(kitchenCategoryOf("Atlantic Salmon", "Other")).toBe("Proteins");
    expect(kitchenCategoryOf("Rolled Oats", "Other")).toBe("Grains");
    expect(kitchenCategoryOf("Red Onions", "Other")).toBe("Produce");
    expect(kitchenCategoryOf("Paneer tikka", "Leftovers")).toBe("Cooked");
    expect(kitchenCategoryOf("Tomatoes", "vegetables")).toBe("Produce");
    expect(kitchenCategoryOf("Anything", "proteins")).toBe("Proteins");
    expect(kitchenCategoryOf("Mystery", "Other")).toBe("Pantry");
  });
});
