import type { KitchenStaple, ShoppingItem, StaplePantry, StaplesResponse } from "@saas/contracts/kitchen";
import { activeShopPantry, onlyPantry, shopReason, shopView, stockedToast } from "@web-console-next/components/kitchen/ks-shop";
import { gotKey } from "@web-console-next/components/kitchen/shopping-list";

function staple(o: Partial<KitchenStaple> & { name: string }): KitchenStaple {
  return {
    id: `stp_${o.name}`,
    foodKey: null,
    status: "low",
    lastPriceMinor: null,
    currency: "INR",
    lastQtyMilli: null,
    lastUnit: null,
    wantQtyMilli: null,
    wantUnit: null,
    boughtAt: null,
    updatedBy: "usr_me",
    updatedAt: "2026-12-01T00:00:00Z",
    ...o,
  };
}
const item = (name: string, addedBy = "usr_me"): ShoppingItem => ({ id: `shp_${name}`, name, qtyMilli: null, unit: null, addedBy, createdAt: "2026-12-01T00:00:00Z" });

const mine: StaplePantry = { owner: { kind: "personal" }, currency: "INR", splitAmong: [], staples: [], isSet: true, items: [item("Bread")] };
const flat: StaplePantry = {
  owner: { kind: "group", orgId: "org_flat", name: "Flat 4B" },
  currency: "INR",
  splitAmong: ["usr_me", "usr_ana"],
  staples: [staple({ name: "Milk", lastPriceMinor: 6000 }), staple({ name: "Rice", status: "out", lastPriceMinor: 14000 }), staple({ name: "Salt", status: "ok" })],
  isSet: true,
  items: [item("Ginger", "usr_ana")],
} as StaplePantry;
const res: StaplesResponse = { pantries: [mine, flat] };

describe("KS-8 Shop", () => {
  it("picks the kept kitchen, else the first group", () => {
    expect(activeShopPantry(res, "personal")).toBe(mine);
    expect(activeShopPantry(res, "all")).toBe(flat);
    expect(activeShopPantry(res, "org_gone")).toBe(flat);
    expect(activeShopPantry({ pantries: [mine] }, "all")).toBe(mine);
  });

  it("rows carry reason, last price and tick; the card sums ticked prices", () => {
    const v = shopView(res, { view: "org_flat", got: [gotKey("org_flat", "staple", "Rice")], meId: "usr_me", names: null });
    expect(v.kitchen).toBe("Flat 4B");
    expect(v.rows.map((r) => r.name).sort()).toEqual(["Ginger", "Milk", "Rice"]);
    const rice = v.rows.find((r) => r.name === "Rice")!;
    expect(rice).toMatchObject({ reason: "Out of stock", lastPriceMinor: 14000, checked: true });
    expect(v.rows.find((r) => r.name === "Milk")!.reason).toBe("Running low");
    expect(v.checkedCount).toBe(1);
    expect(v.checkedTotal).toBe(140);
  });

  it("a KS-4 line shows its reason and last price", () => {
    const p = { ...flat, staples: [], items: [{ ...item("Eggs"), reason: "Running low in pantry", lastPriceMinor: 9000, currency: "INR" }] } as StaplePantry;
    const v = shopView({ pantries: [p] }, { view: "org_flat", got: [], meId: "usr_me" });
    expect(v.rows[0]).toMatchObject({ reason: "Running low in pantry", lastPriceMinor: 9000 });
  });

  it("reasons and toast copy", () => {
    expect(shopReason({ source: "item", addedBy: "usr_me" }, "usr_me")).toBe("Added by You");
    expect(stockedToast(2, "Flat 4B")).toBe("Stocked 2 items into Flat 4B");
    expect(onlyPantry(res, flat).pantries).toEqual([flat]);
  });

  it("an empty kitchen has no rows", () => {
    expect(shopView({ pantries: [] }, { view: "all", got: [], meId: null }).rows).toEqual([]);
  });
});
