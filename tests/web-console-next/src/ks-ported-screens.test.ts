import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { KsPushedScreen } from "@web-console-next/components/ks/pushed";

// cookpool-shared-kitchen KS-16: every remaining kitchen screen sits in the KS pushed shell.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");

describe("KsPushedScreen", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      KsPushedScreen,
      { title: "Groups", subtitle: "3 kitchens", onBack: () => undefined, header: React.createElement("span", null, "search"), footer: React.createElement("span", null, "Save") },
      React.createElement("p", null, "the list"),
    ),
  );
  it("is pinned with the header fixed above its own scroller", () => {
    expect(html).toContain('data-ks="pushed-screen"');
    expect(html).toContain("fixed inset-0");
    expect(html).toContain("ks-legacy");
    expect(html.indexOf('data-ks="sticky-header"')).toBeLessThan(html.indexOf('data-ks="pushed-scroller"'));
    expect(html.indexOf(">search<")).toBeLessThan(html.indexOf('data-ks="pushed-scroller"'));
    expect(html.indexOf(">Save<")).toBeGreaterThan(html.indexOf(">the list<"));
  });
  it("wears the round back, the display title and the subline", () => {
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("font-ks-display");
    expect(html).toContain(">Groups<");
    expect(html).toContain(">3 kitchens<");
  });
  it("drops the back when asked", () => {
    const bare = renderToStaticMarkup(React.createElement(KsPushedScreen, { title: "Allow", noBack: true }));
    expect(bare).not.toContain('aria-label="Back"');
  });
});

describe("the ported screens", () => {
  const SCREENS = [
    "app/(kitchen)/pantry/[itemRef]/page.tsx",
    "components/kitchen/stock-check-canvas-ui.tsx",
    "app/(kitchen)/pantry/new/page.tsx",
    "components/kitchen/shopping-list-ui.tsx",
    "components/kitchen/shopping-run-ui.tsx",
    "components/kitchen/list-run-ui.tsx",
    "app/(kitchen)/groups/page.tsx",
    "app/(kitchen)/groups/[orgSlug]/page.tsx",
    "app/(kitchen)/groups/[orgSlug]/settings/page.tsx",
    "app/(kitchen)/people/page.tsx",
    "components/kitchen/canvas-dish-ui.tsx",
    "components/kitchen/recipe-ui.tsx",
    "components/kitchen/recipe-form-ui.tsx",
    "components/kitchen/plan-views.tsx",
    "components/kitchen/recipe-photo-ui.tsx",
    "components/kitchen/recipe-link-views.tsx",
    "components/kitchen/cook-session-screen.tsx",
    "components/kitchen/community-canvas-ui.tsx",
    "components/kitchen/community-ui.tsx",
    "components/kitchen/community-post-ui.tsx",
    "components/kitchen/explore-views.tsx",
    "components/kitchen/connect-ui.tsx",
  ];
  it.each(SCREENS)("%s renders in KsPushedScreen", (f) => {
    expect(read(f)).toContain("KsPushedScreen");
  });
  it.each(SCREENS)("%s has no dark: variant or enter animation", (f) => {
    const s = read(f);
    expect(s).not.toMatch(/(^|[\s"'`])dark:/);
    expect(s).not.toMatch(/\bcv-rise\b|\bscreen-enter\b/);
  });
  it("the old pushed-page pieces are gone from the kit", () => {
    const kit = read("components/canvas/kit.tsx");
    for (const gone of ["CanvasHead", "CV_PUSHED", "CV_HELD_BAR", "CV_PAGE_BODY", "cvHeldButton", "export function CanvasBack(", "CanvasCard"]) expect(kit).not.toContain(gone);
    expect(read("components/kitchen/sw-ui.tsx")).not.toContain("PatternCover");
  });
});
