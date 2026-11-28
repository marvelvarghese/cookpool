import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-canvas CV-5: Kitchen, exactly the Main board's Kitchen.
const src = `${cwd()}/../../apps/web-console-next/src/components/kitchen`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

describe("Kitchen on the canvas (CV-5)", () => {
  const ui = read("canvas-kitchen-ui.tsx");
  const screen = read("pantry-new-ui.tsx");
  const grid = read("kitchen-grid-ui.tsx");

  it("heads with the unified kitchen switcher (shared with Home), which opens Cook from on the kept choice Home shares", () => {
    expect(ui).toContain('data-vt-keep="kitchen-header"');
    expect(ui).toContain("{title} ▾</span>");
    expect(ui).toContain('title="Cook from"');
    expect(ui).toContain('"All pantries", caption: "Everything you can cook from"');
    expect(ui).toContain("Cook with items from any of them — each one is charged to its own pantry.");
    expect(screen).toContain('import { useKitchenView } from "./kitchen-view";');
    expect(read("canvas-home-ui.tsx")).toContain('import { useKitchenView } from "./kitchen-view";');
  });

  it("draws the basket, 44 and radius 16, with its count in red", () => {
    expect(ui).toContain("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-card");
    expect(ui).toContain("bg-cp-owe");
    expect(screen).toContain("buyCount={listCount}");
  });

  it("has one search, compact 44 and radius 14, with a round clear", () => {
    expect(ui).toContain("h-[44px] items-center gap-2 rounded-[14px]");
    expect(ui).toContain('aria-label="Clear"');
    expect(ui).toContain('"Find in the kitchen"');
  });

  it("puts the cook strip, then Up for grabs, then the tiles, in the board's order", () => {
    const at = (s: string) => screen.indexOf(s);
    expect(at("<KitchenHeader")).toBeLessThan(at("<KitchenSearch"));
    expect(at("<KitchenSearch")).toBeLessThan(at("<CookStrip"));
    expect(at("<CookStrip")).toBeLessThan(at("<UpForGrabs"));
    expect(at("<UpForGrabs")).toBeLessThan(at("<KitchenGrid"));
    expect(grid).toContain("From what&apos;s on your shelves");
    expect(read("up-for-grabs-ui.tsx")).toContain("cv-num text-[13px] font-extrabold uppercase text-muted-foreground");
  });

  it("draws three-across tiles with the dot, the picked chip and, on All, the pantry", () => {
    expect(grid).toContain("grid grid-cols-3 gap-x-2 gap-y-2.5");
    expect(grid).toContain('chip ? "shadow-[0_0_0_3px_hsl(var(--primary))]" : "shadow-none"');
    expect(grid).toContain("data-low");
    expect(grid).toContain("data-pick-chip");
    expect(grid).toContain("text-[11px] font-semibold text-muted-foreground\">{from}</span>");
    expect(screen).toContain('"Nothing like that in the kitchen"');
  });

  it("drops the pre-canvas switcher and round list button", () => {
    expect(read("kitchen-staples-ui.tsx")).not.toContain("PantrySwitcher");
    expect(read("kitchen-staples-ui.tsx")).not.toContain("ShoppingListLink");
  });

  it("uses tokens only", () => {
    expect(ui).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(grid).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });
});
