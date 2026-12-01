import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasStep, type CanvasStepProps } from "@web-console-next/components/kitchen/canvas-guided-ui";
import * as Kit from "@web-console-next/components/canvas/kit";

// cookpool-desktop DK-7: cooking and dishes. From 1024px the dish page, a posted dish, the recipe page
// and step by step use the columns in design.md §5; the narrow pages cap at 720px. 375px is unchanged.
const src = `${cwd()}/../../apps/web-console-next/src/components`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const noop = () => undefined;

const step = (wide?: boolean): string => {
  const p: CanvasStepProps = {
    title: "Dal", number: 2, of: 3, segments: ["done", "current", "todo"], text: "Add the dal", icons: [], flame: null, tip: null,
    timer: null, meanwhile: { text: "Chop the onion", onDo: noop }, nextLabel: "Next step", onBack: noop, onNext: noop, onTimer: noop, onReadAloud: noop,
    steps: [{ key: "a", text: "Heat oil", state: "done" }, { key: "b", text: "Add the dal", state: "current" }, { key: "c", text: "Serve", state: "todo" }],
    onPick: noop,
  };
  if (wide !== undefined) p.wide = wide;
  return renderToStaticMarkup(React.createElement(CanvasStep, p));
};

describe("step by step (DK-7)", () => {
  it("is the phone's one column below 1024px and on the server, with no list of steps", () => {
    const html = step();
    expect(html).toBe(step(false));
    expect(html).not.toContain("data-desktop");
    expect(html).not.toContain('aria-label="Steps"');
    expect(html.indexOf("MEANWHILE")).toBeLessThan(html.indexOf("Next step"));
  });
  it("is three columns from 1024px: the steps, the step and timer large, Meanwhile", () => {
    const html = step(true);
    expect(html).toContain("grid-cols-[240px_minmax(0,1fr)_280px]");
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("text-[34px]");
    expect(html.indexOf('aria-label="Steps"')).toBeLessThan(html.indexOf("Add the dal</p>"));
    expect(html.indexOf("Next step")).toBeLessThan(html.indexOf("MEANWHILE"));
  });
});

describe("the dish page, a posted dish and the recipe page (DK-7)", () => {
  it.each(["kitchen/canvas-cook-ui.tsx", "kitchen/canvas-dish-ui.tsx", "kitchen/recipe-ui.tsx"])("%s goes two columns only from useMinWidth(1024)", (f) => {
    const s = read(f);
    expect(s).toContain("useMinWidth(1024)");
    expect(s).toContain('data-desktop=""');
    expect(s).toContain("grid-cols-2");
  });
  it("puts the main button at the right column's foot", () => {
    const cook = read("kitchen/canvas-cook-ui.tsx");
    const wide = cook.slice(cook.indexOf("if (wide) {"));
    expect(wide.indexOf("{rightCol}")).toBeLessThan(wide.indexOf("{foot}"));
    const dish = read("kitchen/canvas-dish-ui.tsx");
    const dw = dish.slice(dish.indexOf("if (wide) {"));
    expect(dw.indexOf("{whoList}")).toBeLessThan(dw.indexOf("mainButton"));
  });
});

describe("narrow pages (DK-7)", () => {
  it("cap at 720px from 1024px and are display: contents below", () => {
    expect(Kit.CV_NARROW).toMatch(/^contents /);
    expect(Kit.CV_NARROW).toContain("min-[1024px]:max-w-[720px]");
    expect(Kit.CV_NARROW).toContain("min-[1024px]:[&>*]:mx-0");
    for (const f of ["kitchen/recipe-form-ui.tsx", "kitchen/plan-views.tsx", "kitchen/cooked-ui.tsx"]) expect(read(f)).toContain("<CanvasNarrow>");
    for (const f of ["kitchen/cook-hub-views.tsx", "kitchen/recipe-link-views.tsx"]) expect(read(f)).toContain("min-[1024px]:max-w-[720px]");
  });
});
