import type { KitchenItem } from "@saas/contracts/kitchen";
import { formatINR } from "@web-console-next/components/ks/format";
import {
  ksCategoryOf,
  ksFilterRows,
  ksLowCount,
  ksPantryRow,
  ksSwipeQty,
  ksSwipeView,
  ksUseBase,
  ksUsePresets,
  ksUseByLabel,
  parseKsPantrySheet,
} from "@web-console-next/components/kitchen/ks-pantry";

// cookpool-shared-kitchen KS-3: the Pantry tab's rules (parity-inventory §2.1, §3, §4).

const ME = "usr_me";
function item(over: Partial<KitchenItem>): KitchenItem {
  return {
    id: "itm_1", pantry: { kind: "group", orgId: "org_1", slug: "flat", name: "Flat 4B" }, name: "Fresh Milk", category: "Dairy",
    dimension: "volume", displayUnit: "ml", qtyBought: 1000, qtyLeft: 180, qtyBoughtMilli: 1_000_000, qtyLeftMilli: 180_000,
    priceMinor: 6400, currency: "INR", unitPriceMinor: 0, worthMinor: 0, paidBy: "usr_anu", boughtOn: "2026-12-01", expiresOn: null,
    daysToUseBy: 1, wastePolicy: null, wastePolicyOverride: null, state: "active", version: 1, createdBy: "usr_anu",
    createdAt: "", updatedAt: "", ...over,
  } as KitchenItem;
}
const ctx = { meId: ME, names: new Map([["usr_anu", "Anu"]]) };

describe("rows", () => {
  it("reads buyer, low, use-by and price", () => {
    const r = ksPantryRow(item({}), ctx);
    expect(r).toMatchObject({ buyer: "Anu", mine: false, low: true, pct: 18, unit: "ml", remaining: 180, total: 1000, price: 64, useBy: "Tomorrow", urgent: true });
    expect(ksPantryRow(item({ paidBy: ME }), ctx).buyer).toBe("You");
  });
  it("labels use-by", () => {
    expect([ksUseByLabel(null), ksUseByLabel(-1), ksUseByLabel(0), ksUseByLabel(3)]).toEqual([null, "Expired", "Today", "In 3 days"]);
  });
  it("infers the category when the item has none of KS-4's", () => {
    expect(ksCategoryOf({ name: "Basmati Rice", category: "" })).toBe("Grains");
    expect(ksCategoryOf({ name: "x", category: "Vegetables" })).toBe("Produce");
    expect(ksCategoryOf({ name: "x", category: "", kitchenCategory: "Proteins" })).toBe("Proteins");
  });
  it("filters, counts low and sorts by use-by", () => {
    const rows = [item({ id: "a", daysToUseBy: 5, qtyLeftMilli: 900_000 }), item({ id: "b", name: "Paneer", daysToUseBy: 2 }), item({ id: "c", daysToUseBy: null })].map((i) => ksPantryRow(i, ctx));
    expect(ksFilterRows(rows, "", "All").map((r) => r.item.id)).toEqual(["b", "a", "c"]);
    expect(ksLowCount(rows)).toBe(2);
    expect(ksFilterRows(rows, "anu", "Low").map((r) => r.item.id)).toEqual(["b", "c"]);
    expect(ksFilterRows(rows, "paneer", "All").map((r) => r.item.id)).toEqual(["b"]);
  });
});

describe("swipe", () => {
  const milk = ksPantryRow(item({}), ctx);
  it("snaps fives below 500 bought, tens from 500, whole pieces", () => {
    expect(ksSwipeQty({ unit: "g", remaining: 200, total: 200 }, 0.33)).toBe(65);
    expect(ksSwipeQty(milk, 0.5)).toBe(90);
    expect(ksSwipeQty({ unit: "pcs", remaining: 6, total: 12 }, 0.05)).toBe(1);
  });
  it("cancels near the start and shows live usage price for both own and others' items", () => {
    expect(ksSwipeView(milk, 10, 300, formatINR)).toEqual({ kind: "cancel", pillVisible: true });
    const v = ksSwipeView(milk, 18 + 234, 300, formatINR);
    expect(v).toMatchObject({ kind: "measure", qty: 180, pill: "Use 180 ml · ₹11.52" });
    const myMilk = ksPantryRow(item({ paidBy: ME }), ctx);
    expect(ksSwipeView(myMilk, 18 + 234, 300, formatINR)).toMatchObject({ kind: "measure", qty: 180, pill: "Use 180 ml · ₹11.52" });
  });
});

describe("use sheet", () => {
  it("offers presets and converts measurements", () => {
    expect(ksUsePresets({ unit: "pcs", remaining: 6 }).map((p) => p.label)).toEqual(["1 pc", "2 pcs", "3 pcs", "All"]);
    expect(ksUseBase({ unit: "ml", remaining: 180 }, 1, "tbsp")).toBe(15);
    expect(ksUseBase({ unit: "ml", remaining: 180 }, 1, "cup")).toBe(180);
  });
  it("reads the sheet param", () => {
    expect([parseKsPantrySheet("scan"), parseKsPantrySheet("add"), parseKsPantrySheet("x")]).toEqual(["scan", "add", null]);
  });
});
