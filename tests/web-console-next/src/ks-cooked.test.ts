import type { KitchenDish } from "@saas/contracts/kitchen";
import {
  basisPointsOf,
  computeDishShares,
  cookedInKitchen,
  dishMeta,
  draftFromDish,
  isInPantry,
  isSplit,
  largestRemainder,
  leftLabel,
  modeRequest,
  paiseOf,
  postAction,
  setDishSplitMode,
  stepDishServing,
  toggleDishSplitMember,
  updateDishCustomInput,
} from "@web-console-next/components/ks/cooked";

// cookpool-shared-kitchen KS-7: the Cooked drawer and Finalize sheet's share maths (parity-inventory.md §3.7, §3.8, §4).

const ME = "usr_me";
const ANU = "usr_anu";
const MANU = "usr_manu";

function dish(over: Partial<KitchenDish> = {}): KitchenDish {
  return {
    id: "dsh_1", cook: ME, orgId: "org_flat", name: "Paneer rice", portionsHalf: 8, totalMinor: 10000,
    state: "draft", leftoverItemId: null, shares: [], cookedAt: "2026-12-05T08:00:00.000Z",
    ...over,
  } as KitchenDish;
}

describe("largestRemainder", () => {
  it("adds up to the total, the odd paisa to the earlier one", () => {
    expect(largestRemainder(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(largestRemainder(1001, [1, 1, 1])).toEqual([334, 334, 333]);
    expect(largestRemainder(1000, [2, 1])).toEqual([667, 333]);
    expect(largestRemainder(500, [0, 1])).toEqual([0, 500]);
    for (const total of [1, 99, 12345]) for (let n = 1; n < 8; n += 1) {
      expect(largestRemainder(total, Array.from({ length: n }, (_, i) => i + 1)).reduce((s, a) => s + a, 0)).toBe(total);
    }
  });
});

describe("the drawer", () => {
  it("lists the cook's own dishes in the active kitchen, canceled left out", () => {
    const list = [dish(), dish({ id: "dsh_2", orgId: null }), dish({ id: "dsh_3", cook: ANU }), dish({ id: "dsh_4", state: "canceled" })];
    expect(cookedInKitchen(list, "org_flat", ME).map((d) => d.id)).toEqual(["dsh_1"]);
    expect(cookedInKitchen(list, "personal", ME).map((d) => d.id)).toEqual(["dsh_2"]);
  });

  it("shows the meta line, badge and pantry state", () => {
    expect(dishMeta(dish(), new Date("2026-12-05T18:00:00.000Z"))).toBe("Today · 4 servings · ₹100");
    expect(isSplit(dish())).toBe(false);
    expect(isSplit(dish({ state: "finalized" }))).toBe(true);
    expect(isSplit(dish(), new Set(["dsh_1"]))).toBe(true);
    expect(isInPantry(dish({ state: "open" }))).toBe(true);
    expect(postAction(dish())).toBe("post");
    expect(postAction(dish({ state: "open" }))).toBe("already");
    expect(postAction(dish({ orgId: null }))).toBe("personal");
    expect(postAction(dish({ state: "finalized" }))).toBe("closed");
  });
});

describe("the finalize sheet", () => {
  const pool = [ME, ANU, MANU];

  it("opens Equal among the kitchen with the prototype's defaults", () => {
    const d = draftFromDish(dish(), pool, ME);
    expect(d.mode).toBe("equal");
    expect(d.included).toEqual(pool);
    expect(d.servings).toEqual({ [ME]: 1, [ANU]: 1, [MANU]: 1 });
    expect(d.pct[ME]).toBe("33.3");
    expect(d.exact[ME]).toBe("33.34");
    expect(computeDishShares(10000, d)).toMatchObject({ shares: { [ME]: 3334, [ANU]: 3333, [MANU]: 3333 }, used: 3, ready: true });
  });

  it("reopens a saved uneven draft as Exact", () => {
    const saved = dish({ shares: [{ subjectId: ME, exactMinor: 7000, portionsHalf: null }, { subjectId: ANU, exactMinor: 3000, portionsHalf: null }] as KitchenDish["shares"] });
    const d = draftFromDish(saved, pool, ME);
    expect(d.mode).toBe("exact");
    expect(d.included).toEqual([ME, ANU]);
    expect(d.exact).toEqual({ [ME]: "70", [ANU]: "30" });
  });

  it("splits by servings and steps never below 1", () => {
    let d = setDishSplitMode(draftFromDish(dish(), pool, ME), "servings");
    d = stepDishServing(d, ME, 1);
    d = stepDishServing(d, ANU, -5);
    expect(d.servings[ANU]).toBe(1);
    expect(computeDishShares(10000, d)).toMatchObject({ shares: { [ME]: 5000, [ANU]: 2500, [MANU]: 2500 }, used: 4, ready: true });
    expect(modeRequest(d)).toEqual({ mode: "servings", members: [{ subjectId: ME, servings: 2 }, { subjectId: ANU, servings: 1 }, { subjectId: MANU, servings: 1 }] });
  });

  it("holds Finalize until Exact adds up, and says what is left", () => {
    let d = setDishSplitMode(draftFromDish(dish(), [ME, ANU], ME), "exact");
    d = updateDishCustomInput(d, "exact", ME, "60");
    d = updateDishCustomInput(d, "exact", ANU, "30");
    const short = computeDishShares(10000, d);
    expect(short.ready).toBe(false);
    expect(leftLabel(short)).toBe("₹10 left");
    d = updateDishCustomInput(d, "exact", ANU, "40.5");
    expect(leftLabel(computeDishShares(10000, d))).toBe("₹0.50 over");
    d = updateDishCustomInput(d, "exact", ANU, "40");
    expect(computeDishShares(10000, d).ready).toBe(true);
    expect(modeRequest(d).members).toEqual([{ subjectId: ME, exactMinor: 6000 }, { subjectId: ANU, exactMinor: 4000 }]);
  });

  it("holds Finalize until % makes 100", () => {
    let d = setDishSplitMode(draftFromDish(dish(), pool, ME), "percent");
    // 33.3 × 3 = 99.9
    expect(leftLabel(computeDishShares(10000, d))).toBe("0.1% left");
    d = updateDishCustomInput(d, "pct", MANU, "33.4");
    const ok = computeDishShares(10000, d);
    expect(ok.ready).toBe(true);
    expect(Object.values(ok.shares).reduce((s: number, a) => s + (a ?? 0), 0)).toBe(10000);
    expect(modeRequest(d).members[2]).toEqual({ subjectId: MANU, percentBp: 3340 });
  });

  it("toggles members but never removes the last one", () => {
    let d = draftFromDish(dish(), [ME, ANU], ME);
    d = toggleDishSplitMember(d, ANU, 10000);
    expect(d.included).toEqual([ME]);
    expect(toggleDishSplitMember(d, ME, 10000).included).toEqual([ME]);
    d = toggleDishSplitMember(d, ANU, 10000);
    expect(d.included).toEqual([ME, ANU]);
    expect(d.exact).toEqual({ [ME]: "50", [ANU]: "50" });
  });

  it("parses typed rupees and percents", () => {
    expect(paiseOf("12.345")).toBe(1235);
    expect(paiseOf("")).toBeNull();
    expect(paiseOf("-1")).toBeNull();
    expect(basisPointsOf("33.33")).toBe(3333);
    expect(basisPointsOf("101")).toBeNull();
  });
});
