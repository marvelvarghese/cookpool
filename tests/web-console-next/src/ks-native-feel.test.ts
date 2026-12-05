import { cwd } from "node:process";
import { readFileSync } from "node:fs";
import { nextScrollTop } from "@web-console-next/components/kitchen/tab-scroll";

const APP = `${cwd()}/../../apps/web-console-next`;

describe("KS-12 native feel", () => {
  it("restores a path's own scroll, else the top", () => {
    const saved = new Map([["/pantry", 420]]);
    expect(nextScrollTop(saved, "/pantry")).toBe(420);
    expect(nextScrollTop(saved, "/shop")).toBe(0);
  });

  it("has no swiping between tabs or page slides in the kitchen layout", () => {
    const layout = readFileSync(`${APP}/src/app/(kitchen)/layout.tsx`, "utf8");
    expect(layout).not.toContain("<TabSwipe");
    expect(layout).not.toContain("<PageTransitions");
    expect(layout).toContain("<TabScrollMemory");
  });

  it("keeps each tab's header sticky", () => {
    for (const f of ["components/kitchen/ks-pantry-ui.tsx", "components/ks/cook-ui.tsx", "components/kitchen/ks-shop-ui.tsx", "components/kitchen/spliteco-tab-ui.tsx"]) {
      expect(readFileSync(`${APP}/src/${f}`, "utf8")).toContain("<KsStickyHeader");
    }
  });

  it("uses Manrope for text and Plus Jakarta Sans for headings everywhere", () => {
    const css = readFileSync(`${APP}/src/styles/globals.css`, "utf8");
    expect(css).toContain("font-family: var(--font-manrope), -apple-system");
    expect(css).toMatch(/h1, h2, h3, \.font-display \{\n\s+font-family: var\(--font-jakarta\)/);
  });
});

describe("KS-13 fixed shell and font", () => {
  it("pins every tab root like Paytrol: fixed, safe-area strip, own scroller", () => {
    const ui = readFileSync(`${APP}/src/components/ks/ui.tsx`, "utf8");
    expect(ui).toContain("fixed inset-0 z-[5] flex flex-col overflow-hidden pt-[env(safe-area-inset-top)]");
    expect(ui).toContain('data-ks="tab-scroller"');
    for (const f of ["components/kitchen/ks-pantry-ui.tsx", "components/ks/cook-ui.tsx", "components/kitchen/ks-shop-ui.tsx", "components/kitchen/spliteco-tab-ui.tsx"]) {
      expect(readFileSync(`${APP}/src/${f}`, "utf8")).toContain("<KsTabScreen");
    }
  });

  it("no longer forces the system font or caps bold at 600 on .cookpool", () => {
    const css = readFileSync(`${APP}/src/styles/globals.css`, "utf8");
    expect(css).not.toContain('"SF Pro Text"');
    expect(css).not.toMatch(/\.cookpool :where\(\.font-bold[^}]*font-weight: 600/);
  });
});
