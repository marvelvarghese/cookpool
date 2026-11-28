import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-steady SF-2 & SF-3: fixed headers, scrollable content, unified Home/Kitchen switcher, compact density.
const root = `${cwd()}/../../apps/web-console-next/src`;
const layout = readFileSync(`${root}/app/(kitchen)/layout.tsx`, "utf8");
const globals = readFileSync(`${root}/styles/globals.css`, "utf8");
const home = readFileSync(`${root}/components/kitchen/canvas-home-ui.tsx`, "utf8");
const kitchenHead = readFileSync(`${root}/components/kitchen/canvas-kitchen-ui.tsx`, "utf8");
const pantry = readFileSync(`${root}/components/kitchen/pantry-new-ui.tsx`, "utf8");
const grid = readFileSync(`${root}/components/kitchen/kitchen-grid-ui.tsx`, "utf8");
const money = readFileSync(`${root}/components/kitchen/canvas-money-ui.tsx`, "utf8");
const tabBar = readFileSync(`${root}/components/kitchen/tab-bar.tsx`, "utf8");

describe("cookpool-steady: fixed headers and inner scroll (SF-2)", () => {
  it("locks the new frame to h-dvh with <main> as the overflow-y-auto scroller", () => {
    expect(layout).toContain("flex h-dvh flex-col overflow-hidden");
    expect(layout).toContain("min-h-0 flex-1 overflow-y-auto overscroll-contain");
  });

  it("shares the exact same kitchen-selector header on Home and Kitchen with data-vt-keep", () => {
    expect(home).toContain('data-vt-keep="kitchen-header"');
    expect(kitchenHead).toContain('data-vt-keep="kitchen-header"');
    expect(home).toContain('<FoodIcon name="house" size={22} tile={36} />');
    expect(kitchenHead).toContain('<FoodIcon name="house" size={22} tile={36} />');
    expect(globals).toContain('[data-vt-keep="kitchen-header"] { view-transition-name: kp-kitchen-header; }');
  });

  it("pins Kitchen's header+search and Money's header+balance+switch so only lists scroll", () => {
    expect(pantry).toContain('data-kitchen="sticky-top"');
    expect(pantry).toContain("sticky top-0 z-20");
    expect(money).toContain('data-money="sticky-top"');
    expect(money).toContain('data-money="list" className="min-h-0 flex-1 overflow-y-auto overscroll-contain');
  });
});

describe("cookpool-steady: compact density and standalone nav bar (SF-3)", () => {
  it("uses compact Kitchen tiles, cook strip, and symmetric floating tab bar while keeping >= 44px tap targets", () => {
    expect(grid).toContain("max-w-[84px]");
    expect(grid).toContain("h-[56px]");
    expect(tabBar).toContain("h-[44px]");
    expect(tabBar).toContain("rounded-[22px] bg-cp-nav-bg px-2");
    expect(globals).toContain("--cp-bar-h: 60px;");
    expect(globals).toContain("--cp-bar-bottom: 14px;");
    expect(globals).toContain("height: 100lvh;");
  });
});
