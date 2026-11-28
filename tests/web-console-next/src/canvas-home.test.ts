import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-canvas CV-4: Home, exactly the Main board's Home.
const src = `${cwd()}/../../apps/web-console-next/src/components/kitchen`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

describe("Home on the canvas (CV-4)", () => {
  const ui = read("canvas-home-ui.tsx");

  it("heads with the kitchen switcher, which shares Kitchen's kept choice, and the ink avatar", () => {
    expect(ui).toContain("{title} ▾</span>");
    expect(ui).toContain('<CanvasSheet open={open} onClose={() => setOpen(false)} title="Cook from">');
    expect(ui).toContain('import { useKitchenView } from "./kitchen-view";');
    expect(read("pantry-new-ui.tsx")).toContain('import { useKitchenView } from "./kitchen-view";');
    expect(ui).toContain("bg-foreground text-[17px] font-extrabold text-background");
    expect(ui).toContain('`${people} ${people === 1 ? "person" : "people"} cooking`');
  });

  it("searches the Kitchen from one field", () => {
    expect(ui).toContain('placeholder="Search dishes, groceries, people"');
    expect(ui).toContain("`/pantry?q=${encodeURIComponent(t)}`");
  });

  it("draws Cook tonight as the compact white card with its dish floating", () => {
    expect(ui).toContain("relative block h-[116px] overflow-hidden rounded-[22px] bg-card p-4");
    expect(ui).toContain(">COOK TONIGHT</span>");
    expect(ui).toContain('className="cv-float absolute -bottom-3.5 -right-2"');
    expect(read("../canvas/canvas.css")).toContain("@keyframes cv-float");
  });

  it("gives Needs you a card per row on Home", () => {
    expect(read("new-home-ui.tsx")).toMatch(/<NeedsYou[^>]*caughtUp cards \/>/);
    expect(read("inbox-needs-ui.tsx")).toContain('className={cards ? "overflow-hidden rounded-[22px] bg-card" : undefined}');
  });

  it("uses tokens only", () => {
    expect(ui).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });
});
