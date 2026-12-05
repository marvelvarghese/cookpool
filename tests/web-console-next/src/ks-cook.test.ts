import type { KitchenRecipe, RecipeLineMatch, RecipeMatchItem } from "@saas/contracts/kitchen";
import {
  cookDishRequest,
  draftFactorMilli,
  draftFromRecipe,
  draftLinesInput,
  estCostMinor,
  formatSec,
  kitchenMatch,
  lineCostMinor,
  mergeRecipes,
  minusTarget,
  missingBadge,
  plusTarget,
  presetActive,
  presetTarget,
  rankRecipes,
  scaleDraft,
  setLineQty,
  stepTimerLabel,
  stepTimerMinutes,
  toggleLine,
  toggleStep,
} from "@web-console-next/components/ks/cook";

// cookpool-shared-kitchen KS-6: the Cook tab's pure rules (parity-inventory.md §4).

const FLAT = "org_flat";

function item(over: Partial<RecipeMatchItem> & { itemId: string }): RecipeMatchItem {
  return {
    ref: `me:${over.itemId}`,
    orgId: FLAT,
    pantry: { kind: "group", orgId: FLAT, slug: "flat", name: "Flat 4B" },
    name: "x",
    qtyLeftMilli: 1000,
    takeMilli: 0,
    unit: "g",
    expiresOn: null,
    ...over,
  };
}

function lineMatch(over: Partial<RecipeLineMatch> & { position: number }): RecipeLineMatch {
  return { status: "have", needMilli: 1000, needQuantity: 1, unit: "g", availableMilli: 1000, items: [], ...over };
}

function line(position: number, name: string, quantity: number | null, unit: string | null, isMain = false) {
  return {
    position,
    foodKey: null,
    name,
    qtyMilli: quantity === null ? null : quantity * (unit === "kg" ? 1_000_000 : 1000),
    quantity,
    unit,
    dimension: quantity === null ? null : ("mass" as const),
    toTaste: quantity === null,
    isMain,
  };
}

const recipe = {
  lines: [line(0, "Paneer", 200, "g", true), line(1, "Rice", 150, "g"), line(2, "Salt", null, null), line(3, "Ghee", 0.5, "tsp")],
} as unknown as Pick<KitchenRecipe, "lines">;

describe("kitchenMatch (getRecipeMatch)", () => {
  it("counts a line as had only from the active kitchen with something left, or always", () => {
    const m = kitchenMatch(
      {
        lines: [
          lineMatch({ position: 0, items: [item({ itemId: "a" })] }),
          lineMatch({ position: 1, items: [item({ itemId: "b", orgId: null })] }),
          lineMatch({ position: 2, status: "always" }),
          lineMatch({ position: 3, items: [item({ itemId: "c", qtyLeftMilli: 0 })] }),
        ],
      },
      FLAT,
    );
    expect(m).toEqual({ lines: 4, have: 2, missingCount: 2, matchPct: 50 });
    expect(kitchenMatch({ lines: [lineMatch({ position: 0, items: [item({ itemId: "b", orgId: null })] })] }, "personal").missingCount).toBe(0);
  });
});

describe("rankRecipes", () => {
  const entries = [
    { recipe: { id: "1", name: "Paneer bowl", minutes: 30 }, match: kitchenMatch({ lines: [lineMatch({ position: 0 })] }, FLAT) },
    { recipe: { id: "2", name: "Egg bowl", minutes: 15 }, match: { lines: 2, have: 2, missingCount: 0, matchPct: 100 } },
    { recipe: { id: "3", name: "Salmon", minutes: null }, match: null },
  ];
  it("sorts by missing count, unread last", () => {
    expect(rankRecipes(entries, "all", "").map((e) => e.recipe.id)).toEqual(["2", "1", "3"]);
  });
  it("filters Ready now, Under 20m and the search", () => {
    expect(rankRecipes(entries, "ready", "").map((e) => e.recipe.id)).toEqual(["2"]);
    expect(rankRecipes(entries, "quick", "").map((e) => e.recipe.id)).toEqual(["2"]);
    expect(rankRecipes(entries, "all", "BOWL").map((e) => e.recipe.id)).toEqual(["2", "1"]);
  });
  it("words the badge and merges lists once", () => {
    expect(missingBadge(0)).toBe("✓ 0 missing · Cook now");
    expect(missingBadge(3)).toBe("3 missing");
    expect(mergeRecipes([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
});

describe("the draft (scaleByMainIngredient)", () => {
  it("scales every amount by main ÷ base, to one decimal, leaving to-taste lines", () => {
    const d = scaleDraft(draftFromRecipe(recipe), 300);
    expect(d.lines.map((l) => l.qty)).toEqual([300, 225, null, 0.8]);
    expect(draftFactorMilli(d)).toBe(1500);
    expect(presetActive(d, 1.5)).toBe(true);
    expect(presetTarget(d, 2)).toBe(400);
  });
  it("keeps the main at least 1 and rescales when the main line is edited", () => {
    const d = draftFromRecipe(recipe);
    expect(setLineQty(d, 0, 0).mainQty).toBe(1);
    expect(setLineQty(d, 0, 100).lines[1]!.qty).toBe(75);
    expect(setLineQty(d, 1, 999).lines[1]!.qty).toBe(999);
    expect(setLineQty(d, 1, 999).mainQty).toBe(200);
  });
  it("steps −/+ by a quarter, at least one whole", () => {
    expect(minusTarget(200)).toBe(150);
    expect(plusTarget(200)).toBe(250);
    expect(plusTarget(1)).toBe(2);
    expect(minusTarget(1)).toBe(1);
  });
  it("unticks lines and strikes steps", () => {
    const d = toggleStep(toggleLine(draftFromRecipe(recipe), 1), 2);
    expect(d.lines[1]!.checked).toBe(false);
    expect(d.steps[2]).toBe(true);
  });
  it("writes the tweaks back as recipe lines", () => {
    const lines = draftLinesInput(recipe, scaleDraft(draftFromRecipe(recipe), 400));
    expect(lines[0]).toEqual({ foodKey: null, name: "Paneer", quantity: 400, unit: "g", isMain: true });
    expect(lines[2]).toEqual({ foodKey: null, name: "Salt", toTaste: true, isMain: false });
  });
});

describe("cost (price ÷ total × qty)", () => {
  const prices = new Map([
    ["a", { priceMinor: 40000, qtyBoughtMilli: 400_000 }], // ₹400 for 400 g: ₹1/g
    ["b", { priceMinor: 10000, qtyBoughtMilli: 1_000_000 }], // ₹100 for 1 kg: ₹0.10/g
  ]);
  it("prices a line from the kitchen's items", () => {
    const m = lineMatch({ position: 0, needMilli: 200_000, availableMilli: 400_000, items: [item({ itemId: "a", takeMilli: 200_000 })] });
    expect(lineCostMinor(m, FLAT, prices, 200_000)).toBe(20000);
    expect(lineCostMinor(m, FLAT, prices, 300_000)).toBe(30000);
    expect(lineCostMinor(lineMatch({ position: 0 }), FLAT, prices, 1000)).toBeNull();
  });
  it("adds ticked lines only", () => {
    const d = draftFromRecipe(recipe);
    const match = [
      lineMatch({ position: 0, needMilli: 200_000, availableMilli: 400_000, items: [item({ itemId: "a", takeMilli: 200_000 })] }),
      lineMatch({ position: 1, needMilli: 150_000, availableMilli: 1_000_000, items: [item({ itemId: "b", takeMilli: 150_000 })] }),
    ];
    expect(estCostMinor(d, match, FLAT, prices)).toBe(20000 + 1500);
    expect(estCostMinor(toggleLine(d, 1), match, FLAT, prices)).toBe(20000);
  });
});

describe("Cooked! (the dish request)", () => {
  it("takes each ticked line from the kitchen's items, capped by what is left, in assign mode", () => {
    const d = toggleLine(scaleDraft(draftFromRecipe(recipe), 300), 1);
    const req = cookDishRequest({
      name: "Paneer bowl",
      recipeId: "rcp_1",
      kitchen: FLAT,
      serves: 2,
      draft: d,
      matchLines: [
        lineMatch({
          position: 0,
          needMilli: 300_000,
          availableMilli: 400_000,
          items: [item({ itemId: "a", qtyLeftMilli: 250_000, takeMilli: 250_000 }), item({ itemId: "p", orgId: null, takeMilli: 50_000 }), item({ itemId: "z", takeMilli: 0 })],
        }),
        lineMatch({ position: 1, items: [item({ itemId: "b" })] }),
      ],
      stock: new Map([
        ["a", { qtyLeftMilli: 250_000, dimension: "mass" as const }],
        ["z", { qtyLeftMilli: 100_000, dimension: "mass" as const }],
      ]),
    });
    expect(req).toEqual({
      name: "Paneer bowl",
      orgId: FLAT,
      portionsHalf: 6,
      splitMode: "assign",
      ingredients: [
        { itemId: "a", quantity: 250, unit: "g", recipeLine: 0 },
        { itemId: "z", quantity: 50, unit: "g", recipeLine: 0 },
      ],
      recipeId: "rcp_1",
      recipeFactorMilli: 1500,
    });
  });
});

describe("timers", () => {
  it("words mm:ss, a step's minutes and its label", () => {
    expect(formatSec(605)).toBe("10:05");
    expect(stepTimerMinutes({ minSeconds: 480, maxSeconds: 600 })).toBe(10);
    expect(stepTimerMinutes({ minSeconds: null, maxSeconds: null })).toBeNull();
    expect(stepTimerLabel("Smoky Paneer Tikka", 2)).toBe("Smoky Step 3");
  });
});
