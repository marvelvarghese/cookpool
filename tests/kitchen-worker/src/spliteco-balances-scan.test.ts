// Balances and scanning from SplitEco (cookpool-on-spliteco SX-7, design §6):
// a kitchen's balances are SplitEco's group balances seen from the caller,
// with Open in SplitEco and no settle up; "Can't reach SplitEco" is a 503.
// Scan a receipt sends the photo to SplitEco's /scan with the caller's token
// (Cookpool has no AI key, and COOKING_AI stays off) and matches the items.

import type { AiReceiptResponse, KitchenBalancesResponse } from "@saas/contracts/kitchen";
import { createHarness, envelope, newGroup, subOf, type Envelope, type Group, type Harness } from "./harness.js";

const RAHUL = "usr_rahul";
const ANU = "usr_anu";

let h: Harness;
let flat: Group;

beforeEach(() => {
  h = createHarness({ env: { SPLITECO_APP_URL: "https://stage.spliteco.app/" } });
  flat = newGroup("Flat 4B");
  h.grant(RAHUL, flat, "builder");
  h.grant(ANU, flat, "owner");
});

afterEach(() => h.close());

async function call<T>(method: string, url: string, as: string, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}) });
  return { status: res.status, body: await envelope<T>(res) };
}

const balancesPath = () => `/v1/organizations/${flat.publicId}/kitchen/spliteco/balances`;

describe("a kitchen's balances", () => {
  it("are SplitEco's, from where the caller stands, with Open in SplitEco", async () => {
    h.splitecoBalances = {
      data: {
        groupId: h.splitecoGroup(flat)!.id,
        simplifyDebts: true,
        members: [
          { userId: subOf(ANU), displayName: "Anu", avatarColor: "#000", balances: [{ currency: "INR", amountCents: 35000 }] },
          { userId: subOf(RAHUL), displayName: "Rahul", avatarColor: "#000", balances: [{ currency: "INR", amountCents: -35000 }] },
          { userId: "frn_meera", displayName: "Meera", avatarColor: "#000", balances: [] },
        ],
        transfers: [{ fromUserId: subOf(RAHUL), toUserId: subOf(ANU), currency: "INR", amountCents: 35000 }],
        totalSpent: [],
      },
    };
    const res = await call<KitchenBalancesResponse>("GET", balancesPath(), RAHUL);
    expect(res.status).toBe(200);
    const b = res.body.data.balances;
    expect(b.youOwe).toEqual([{ currency: "INR", amountMinor: 35000 }]);
    expect(b.youAreOwed).toEqual([]);
    expect(b.withYou).toEqual([{ splitecoUserId: subOf(ANU), subjectId: ANU, displayName: "Anu", direction: "you_owe", currency: "INR", amountMinor: 35000 }]);
    expect(b.people.map((p) => [p.displayName, p.isMe, p.subjectId])).toEqual([
      ["Rahul", true, RAHUL],
      ["Anu", false, ANU],
      ["Meera", false, null],
    ]);
    expect(b.splitecoUrl).toBe(`https://stage.spliteco.app/orgs/home/splits?group=${h.splitecoGroup(flat)!.id}`);
    // Read as the caller, through their own SplitEco organization.
    expect(h.splitecoRequests.some((r) => r.as === RAHUL && r.path.endsWith("/balances"))).toBe(true);
  });

  it("answer 503 when SplitEco can't be reached", async () => {
    h.splitecoBalances = { status: 503 };
    expect((await call("GET", balancesPath(), RAHUL)).status).toBe(503);
  });

  it("are only for people in the kitchen", async () => {
    expect((await call("GET", balancesPath(), "usr_stranger")).status).toBe(404);
  });
});

/** A few real JPEG header bytes and filler, in base64. */
const jpeg = () => {
  const buffer = Buffer.alloc(3000, 0x5a);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]).copy(buffer);
  return buffer.toString("base64");
};

describe("Scan a receipt", () => {
  it("is read by SplitEco's /scan as the caller, with COOKING_AI off, and its items become lines", async () => {
    h.splitecoScan = {
      scan: {
        kind: "receipt",
        confidence: 0.9,
        summary: "Groceries at DMart",
        odometer: null,
        receipt: {
          merchant: "DMart", date: "2026-12-01", currency: "INR",
          items: [
            { name: "Toor dal 1kg", quantity: 2, unitCents: 16000, totalCents: 32000 },
            { name: "Bananas", quantity: 6, unitCents: null, totalCents: 6000 },
          ],
          subtotalCents: 38000, taxCents: 1900, taxLabel: "GST", serviceCents: null, discountCents: 900, tipCents: null,
          totalCents: 39000, category: "groceries",
        },
      },
    };
    const res = await call<AiReceiptResponse>("POST", "/v1/kitchen/me/ai/receipt", RAHUL, { image: jpeg() });
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r).toMatchObject({ store: "DMart", date: "2026-12-01", total: 39000, sumMinor: 38000, totalMatches: true });
    expect(r.lines.map((l) => [l.text, l.quantity, l.unit, l.priceMinor])).toEqual([
      ["Toor dal 1kg", 2, "kg", 32000],
      ["Bananas", 6, "pcs", 6000],
    ]);
    expect(r.adjustments).toEqual([
      { kind: "tax", label: "GST", amountMinor: 1900 },
      { kind: "discount", label: "Discount", amountMinor: -900 },
    ]);
    const scan = h.splitecoRequests.filter((x) => x.path.endsWith("/splits/scan"));
    expect(scan).toHaveLength(1);
    expect(scan[0]).toMatchObject({ method: "POST", as: RAHUL, body: { mediaType: "image/jpeg", hint: "receipt" } });
    expect(h.env.COOKING_AI).toBeUndefined();
  });

  it("says when the photo is not a receipt, passes SplitEco's limit on, and is 503 when SplitEco is down", async () => {
    expect((await call("POST", "/v1/kitchen/me/ai/receipt", RAHUL, { image: jpeg() })).status).toBe(422);
    h.splitecoScan = { status: 429 };
    expect((await call("POST", "/v1/kitchen/me/ai/receipt", RAHUL, { image: jpeg() })).status).toBe(429);
    h.splitecoScan = { status: 503 };
    expect((await call("POST", "/v1/kitchen/me/ai/receipt", RAHUL, { image: jpeg() })).status).toBe(503);
  });

  it("refuses a bad photo before calling SplitEco", async () => {
    expect((await call("POST", "/v1/kitchen/me/ai/receipt", RAHUL, { image: "not a photo" })).status).toBe(422);
    expect(h.splitecoRequests.some((x) => x.path.endsWith("/scan"))).toBe(false);
  });
});
