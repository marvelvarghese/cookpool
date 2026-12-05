import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// Stage fixes after CV-17: a closed sheet showed through Home, and the canvas weights were capped.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

describe("what floats over the page stays over the page", () => {
  const css = read("components/canvas/canvas.css");

  it("has no rise animation at all: no transform can trap a fixed child, nothing blinks when a section mounts late", () => {
    expect(css).not.toMatch(/\.cv-rise > \*[^{]*\{[^}]*animation/);
    expect(css).not.toContain("@keyframes cv-rise");
  });

  it("hides a closed sheet or panel, not only moves it away", () => {
    expect(css).toContain(".cv-sheet, .cv-panel { visibility: hidden;");
    expect(css).toContain('.cv-sheet[data-open="true"], .cv-panel[data-open="true"] { visibility: visible;');
  });
});

describe("the font", () => {
  it("declares Plus Jakarta Sans' whole axis, so the canvas's 700 and 800 render", () => {
    expect(read("lib/font.ts")).toContain('weight: "200 800"');
  });
});

describe("Back out of a layer (Settle up, a person, Remind)", () => {
  const kit = read("components/canvas/kit.tsx");
  const css = read("components/canvas/canvas.css");

  it("starts a morph's header below the status bar, so Back can be tapped in the installed app", () => {
    expect(css).toMatch(/\.cv-morph \{[^}]*padding-top: env\(safe-area-inset-top\);/);
  });

  it("makes every morph, sheet and panel one step of the phone's Back", () => {
    expect(kit).toContain("export function useLayerBack(open: boolean, close: (() => void) | undefined): void {");
    expect(kit).toContain("window.history.pushState({ ...(window.history.state ?? {}), cvLayer: id }, \"\");");
    for (const fn of ["CanvasSheet", "CanvasPanel", "CanvasMorph"]) {
      const body = kit.slice(kit.indexOf(`export function ${fn}(`));
      expect(body.slice(0, body.indexOf("\n}\n"))).toContain("useLayerBack(open, onClose);");
    }
  });
});

describe("performance", () => {
  const css = read("components/canvas/canvas.css");

  it("grows a morph with transform and opacity only, never clip-path", () => {
    const morph = css.slice(css.indexOf(".cv-morph {"), css.indexOf(".cv-morph .cv-in"));
    expect(morph).not.toMatch(/clip-path\s*:/);
    expect(morph).toContain("will-change: transform, opacity;");
  });

  it("drops full-screen blur", () => {
    expect(css).toContain('.cookpool-new [class*="backdrop-blur"] { -webkit-backdrop-filter: none; backdrop-filter: none; }');
  });

  it("listens to touchmove without passive only while a claimed drag is live", () => {
    const g = read("lib/gestures.ts");
    const start = g.slice(g.indexOf("const onStart"), g.indexOf("const onMove"));
    expect(start).toContain('el.addEventListener("touchmove", onMove, active);');
    const tail = g.slice(g.lastIndexOf('el.addEventListener("touchstart"'));
    expect(tail).not.toContain('el.addEventListener("touchmove"');
  });
});

