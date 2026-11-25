/**
 * cookpool-canvas CV-17 (second part): the Cook tab (`/cook`) and a recipe's
 * link (`/r/<code>`) are on the canvas kit — the Cook tab's lists are rows
 * cards with food tiles, its quiet ways in are menu rows, and the link page
 * is the Recipe board's head, rows card, STEPS and held button.
 */
import { readFileSync } from "node:fs";
import { cwd } from "node:process";

const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("the Cook tab on the canvas (CV-17)", () => {
  // The Link wrapper can't be rendered here, so these read the source (the
  // rendered checks are in kitchen-cook-hub.test.ts).
  it("draws its lists as rows cards with food tiles, and See all as the card's foot", () => {
    const views = read("components/kitchen/cook-hub-views.tsx");
    expect(views).toContain('data-cook-hub="canvas"');
    expect(views).toContain('data-cv="rows-card"');
    expect(views).toContain("<CanvasLineTile icon={foodIconFor(r.name)} />");
    expect(views).toContain("className={CV_CARD_FOOT}");
    expect(views).toContain("CV_HEADING");
    expect(views).toContain('<CanvasMenuRow href={NEW_RECIPE_HREF} label="New recipe"');
    expect(views).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });

  it("Explore, From a photo and Community stay, as menu rows", () => {
    const ui = read("components/kitchen/cook-hub-ui.tsx");
    expect(ui).toContain('<CanvasMenuRow href={EXPLORE_HREF} label="Explore"');
    expect(ui).toContain("<RecipePhotoEntry />");
    expect(ui).toContain("<HubCommunityLink href={COMMUNITY_HREF} />");
    expect(read("components/kitchen/recipe-photo-ui.tsx")).toContain('<CanvasMenuRow href={RECIPE_PHOTO_HREF} label="From a photo"');
    expect(read("components/kitchen/cook-hub-views.tsx")).not.toContain("HUB_QUIET");
  });
});

describe("a recipe's link on the canvas (CV-17)", () => {
  it("is the Recipe board's head, rows card, steps and held bar", () => {
    const views = read("components/kitchen/recipe-link-views.tsx");
    expect(views).toContain("<RecipeHead ");
    expect(views).toContain("<RecipeSteps steps={steps} />");
    expect(views).toContain("<CanvasLineTile icon={foodIconFor(l.name)} />");
    expect(views).toContain('data-cv="recipe-bar"');
    expect(views).not.toContain("KCard");
    expect(views).not.toContain("StepsSection");
    const ui = read("components/kitchen/recipe-link-ui.tsx");
    expect(ui).toContain("<CanvasBackButton onBack={back} />");
    expect(ui).not.toContain("KCard");
  });
});
