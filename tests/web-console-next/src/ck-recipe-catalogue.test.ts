import { parseRecipeRef } from "@web-console-next/components/kitchen/recipes";
import {
  CATALOGUE_RECIPES,
  CATALOGUE_SPECS,
  findCatalogueRecipe,
  matchCatalogueRecipe,
  photoForRecipe,
} from "@web-console-next/components/ks/recipe-catalogue";

describe("Kerala & Indian recipe catalogue (CK-7)", () => {
  it("includes all requested Kerala & Indian dishes with valid rcp_ IDs and photo URLs", () => {
    const names = CATALOGUE_SPECS.map((s) => s.name.toLowerCase());
    for (const required of [
      "kozhikoden biriyani",
      "kerala chicken curry",
      "chilly chicken",
      "butter chicken",
      "crispy dosa",
      "malabar ghee rice",
      "kerala beef curry",
      "kerala beef roast",
    ]) {
      expect(names).toContain(required);
    }

    for (const spec of CATALOGUE_SPECS) {
      expect(parseRecipeRef(spec.id)).toBe(spec.id);
      expect(spec.photoUrl).toMatch(/^https:\/\//);
      expect(photoForRecipe(spec.id)).toBe(spec.photoUrl);
      const full = findCatalogueRecipe(spec.id);
      expect(full).not.toBeNull();
      expect(full!.lines.length).toBeGreaterThanOrEqual(5);
      expect(full!.steps.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("matches catalogue ingredients against the active kitchen's pantry stock", () => {
    const biriyani = CATALOGUE_RECIPES.find((r) => r.id === "rcp_catKozhikodenBiriyani")!;
    const match = matchCatalogueRecipe(
      biriyani,
      [
        { name: "Chicken Breast", pantry: { kind: "group", orgId: "org_1", slug: "flat-4b", name: "Flat 4B" }, qtyLeftMilli: 500_000, canUse: true },
        { name: "Red Onion", pantry: { kind: "group", orgId: "org_1", slug: "flat-4b", name: "Flat 4B" }, qtyLeftMilli: 300_000, canUse: true },
        { name: "Pure Ghee", pantry: { kind: "group", orgId: "org_1", slug: "flat-4b", name: "Flat 4B" }, qtyLeftMilli: 200_000, canUse: true },
        { name: "Tomato", pantry: { kind: "group", orgId: "org_other", slug: "other", name: "Other" }, qtyLeftMilli: 200_000, canUse: true },
      ],
      "org_1",
    );
    // Chicken + Onion + Ghee + to-taste Coriander & Mint = 4 matched
    expect(match.have).toBe(4);
    expect(match.missingCount).toBe(biriyani.lines.length - 4);
    expect(match.matchPct).toBe(Math.round((4 / biriyani.lines.length) * 100));
  });
});
