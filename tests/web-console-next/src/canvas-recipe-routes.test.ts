/**
 * cookpool-canvas CV-17 (recipe routes): New recipe and its photo flow, Edit,
 * the plan and Cooked! take the canvas kit in the look of the Recipe and
 * Guided boards: the white head rounded below, white cards with caps labels,
 * food tiles, steps numbered on the tint, the foot bar and the kit's panel.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { planOf, planSizes } from "@web-console-next/components/kitchen/guided-steps";
import { PlanView } from "@web-console-next/components/kitchen/plan-views";
import { sessionHref } from "@web-console-next/components/kitchen/recipes";
import { CanvasHead, CanvasStepNumber, CanvasFootBar, cvBarButton } from "@web-console-next/components/canvas/kit";
import { guidedCurry } from "./kitchen-guided-fixtures";

const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const FILES = ["recipe-form-ui.tsx", "recipe-photo-ui.tsx", "plan-ui.tsx", "plan-views.tsx", "cooked-ui.tsx", "step-editor-ui.tsx"];

describe("the kit's pushed page (CV-17)", () => {
  it("draws the white head rounded below, the eyebrow, the 24/800 title and its meta", () => {
    const html = renderToStaticMarkup(React.createElement(CanvasHead, { back: React.createElement("span"), eyebrow: "Dal tadka", title: "The plan", meta: "Serves 2" }));
    expect(html).toContain('data-cv="head"');
    expect(html).toContain("rounded-b-[32px] bg-card");
    expect(html).toContain("text-[24px] font-extrabold");
    expect(html).toContain("uppercase");
  });
  it("numbers a step on the tint and holds the foot's buttons 1 : 2", () => {
    expect(renderToStaticMarkup(React.createElement(CanvasStepNumber, { n: 3 }))).toContain("bg-[hsl(var(--cp-accent-tint))]");
    const foot = renderToStaticMarkup(React.createElement(CanvasFootBar, null, React.createElement("a"), React.createElement("a")));
    expect(foot).toContain("grid-cols-[1fr_2fr]");
    expect(cvBarButton(true)).toContain("h-14");
    expect(cvBarButton(true)).toContain("rounded-[18px]");
  });
});

describe("the plan on the canvas", () => {
  it("is the head, the size switch, the steps card and Start step by step held at the foot", () => {
    const curry = guidedCurry();
    const html = renderToStaticMarkup(React.createElement(PlanView, { name: curry.name, plan: planOf(curry, 450), sizes: planSizes(curry, 450), onSize: () => undefined, startHref: sessionHref("rcp_curry", 450) }));
    expect(html).toContain('data-cv="head"');
    expect(html).toContain("The plan");
    expect(html).toMatch(/STEPS · \d+/);
    expect(html).toContain('data-cv="foot-bar"');
    expect(html).toContain("MEANWHILE");
    expect(html).not.toContain("shadow-cp-card");
  });
});

describe("the recipe routes compose the kit", () => {
  it("the form is the head and white cards, each ingredient on its food tile", () => {
    const form = read("components/kitchen/recipe-form-ui.tsx");
    expect(form).toContain("<CanvasPage");
    expect(form).toContain("<CanvasHead");
    expect(form).toContain("INGREDIENTS · {form.lines.length}");
    expect(form).toContain('<FoodIcon name={foodIconFor(line.name || "pot")} tile={42}');
    expect(form).toContain("<CanvasFootBar>");
    expect(form).toContain("Delete recipe");
  });
  it("the photo flow keeps Pick, Reading, the result and its editor, on the canvas", () => {
    const photo = read("components/kitchen/recipe-photo-ui.tsx");
    for (const words of ["<CanvasHead", "Take a photo", "From photos", "Reading the page…", "Open in editor", "Save recipe", "Type it in", "Try another photo", "<CanvasStepNumber"]) expect(photo).toContain(words);
    expect(photo).toContain('label="From a photo"');
  });
  it("Cooked! is the white head with the dish's tile, its buttons at the foot, and Who ate? in the kit's panel", () => {
    const cooked = read("components/kitchen/cooked-ui.tsx");
    expect(cooked).toContain('data-cv="cooked"');
    expect(cooked).toContain("<CanvasFootBar stack>");
    expect(cooked).toContain('<CanvasPanel open onClose={onClose} title="Who ate?"');
    expect(cooked).not.toContain("SheetContent");
  });
  it.each(FILES)("%s keeps no pre-canvas kit pieces or raw colours", (f) => {
    const s = read(`components/kitchen/${f}`);
    expect(s).not.toMatch(/\bKCard\b|\bK_BUTTON\b|\bK_BUTTON_QUIET\b|\bK_INPUT\b|\bMAIN_BUTTON\b/);
    expect(s).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });
});
