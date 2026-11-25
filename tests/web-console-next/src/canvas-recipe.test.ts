import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { howMuchLine, lineWhere, recipeLines, recipeMeta } from "@web-console-next/components/kitchen/canvas-recipe";
import { HowMuchCard, RecipeBar, RecipeHead, RecipeLines, RecipeSteps } from "@web-console-next/components/kitchen/canvas-recipe-views";
import { ANU, curryMatch, matchItem, recipe } from "./kitchen-recipe-fixtures";

// cookpool-canvas CV-9: the recipe page, exactly the Recipe board.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const none = () => undefined;
const CURRY = recipe();

describe("the head", () => {
  it("says the minutes and who it is by: by you, from Anu, by Cookpool", () => {
    expect(recipeMeta(CURRY)).toBe("45 min · by you");
    expect(recipeMeta(recipe({ source: { recipeId: "rcp_0", ownerId: ANU, ownerName: "Anu Thomas" } }))).toBe("45 min · from Anu");
    expect(recipeMeta(recipe({ isSystem: true, mine: false, minutes: null }))).toBe("by Cookpool");
  });

  it("draws the white head rounded below, the 72 tile, the name in 24/800 and the meta in 13/600", () => {
    const out = html(React.createElement(RecipeHead, { name: "Dal tadka", meta: "25 min · by you", icon: "Toor dal", back: React.createElement("span", null, "B"), actions: React.createElement("span", null, "Share") }));
    expect(out).toContain("rounded-b-[32px] bg-card");
    expect(out).toContain("h-[72px] w-[72px]");
    expect(out).toContain('text-[24px] font-extrabold');
    expect(out).toContain(">Dal tadka<");
    expect(out).toContain('text-[13px] font-semibold text-muted-foreground">25 min · by you<');
    expect(out).toContain(">Share<");
  });
});

describe("How much", () => {
  it("names the main item at this size, then serves", () => {
    expect(howMuchLine(CURRY, 1000)).toBe("1 kg chicken · serves");
    expect(howMuchLine(CURRY, 450)).toBe("450 g chicken · serves");
    expect(howMuchLine({ lines: [] }, 1000)).toBe("Serves");
  });

  it("draws HOW MUCH and − 4 + on the cream", () => {
    const out = html(React.createElement(HowMuchCard, { line: "1 katori dal · serves", serves: "4", canFewer: true, canMore: false, onFewer: none, onMore: none }));
    expect(out).toContain(">HOW MUCH<");
    expect(out).toContain(">1 katori dal · serves<");
    expect(out).toContain('aria-label="Fewer"');
    expect(out).toContain('aria-label="More" disabled=""');
    expect(out).toContain("h-11 shrink-0 items-center gap-1 rounded-[14px] bg-background");
    expect(out).toContain(">4<");
  });
});

describe("the ingredients, with where they are", () => {
  it("says ✓ In the pantry (yours is Mine), Short, Missing · add to To buy, Always have", () => {
    const lines = recipeLines(CURRY, 1000, curryMatch(1000));
    expect(lines.map((l) => l.where?.text)).toEqual([
      "Short · you have 450 g",
      "✓ In Flat 4B",
      "✓ In Flat 4B",
      "Missing · add to To buy",
      "✓ In Mine",
      "✓ In Flat 4B +1",
      "Always have",
      "Always have",
    ]);
    expect(lines[3]!.where).toMatchObject({ tone: "get", addable: true });
    expect(lineWhere({ unit: "g" }, null)).toBeNull();
    expect(lineWhere({ unit: "g" }, { status: "have", availableMilli: 1, items: [matchItem("me", 1)] })).toMatchObject({ text: "✓ In Mine", tone: "have" });
  });

  it("draws each on its food tile (42), its where in colour, and its amount in 14/800; Missing is a button", () => {
    const out = html(React.createElement(RecipeLines, { lines: recipeLines(CURRY, 1000, curryMatch(1000)), onNeed: none }));
    expect(out).toContain('data-food-tile="');
    expect(out).toContain("width:42px");
    expect(out).toContain('text-cp-owed">✓ In Flat 4B<');
    expect(out).toMatch(/<button type="button" class="[^"]*text-cp-owe">Missing · add to To buy</);
    expect(out).toContain("text-[14px] font-extrabold\">1 kg<");
    expect(out).toContain("shadow-[inset_0_1px_0_hsl(var(--cp-line))]");
  });
});

describe("the steps and the foot", () => {
  it("numbers the steps on the tint under STEPS · n", () => {
    const out = html(React.createElement(RecipeSteps, { steps: [{ number: 1, text: "Rinse the dal", sub: null }, { number: 2, text: "Fry onion", sub: "8–10 min · hands off" }] }));
    expect(out).toContain(">STEPS · 2<");
    expect(out).toContain("h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cp-accent-tint text-[12px] font-extrabold");
    expect(out).toContain("8–10 min · hands off");
  });

  it("has Plan and Start step by step, 1 : 2; Start cooking alone without steps", () => {
    const out = html(React.createElement(RecipeBar, { planHref: "/recipes/r/plan", startHref: "/cook/session?recipe=r&f=1000", stepByStep: true }));
    expect(out).toContain("grid-cols-[1fr_2fr]");
    expect(out).toMatch(/href="\/recipes\/r\/plan"[^>]*>Plan</);
    expect(out).toMatch(/href="\/cook\/session\?recipe=r&amp;f=1000"[^>]*>Start step by step</);
    const plain = html(React.createElement(RecipeBar, { planHref: null, startHref: "/cook/session", stepByStep: false }));
    expect(plain).not.toContain(">Plan<");
    expect(plain).toContain(">Start cooking<");
  });

  it("is what the page draws, and the pre-canvas parts are gone", () => {
    const page = read("components/kitchen/recipe-ui.tsx");
    for (const part of ["<RecipeHead", "<HowMuchCard", "<RecipeLines", "<RecipeSteps", "<RecipeBar"]) expect(page).toContain(part);
    const views = read("components/kitchen/recipe-views.tsx");
    for (const gone of ["RecipeHeader", "IngredientsSection", "ServingsStepper", "StartCookingBar"]) expect(views).not.toContain(`export function ${gone}`);
  });
});
