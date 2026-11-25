import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// Stage fixes after CV-17: a closed sheet showed through Home, and the canvas weights were capped.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

describe("what floats over the page stays over the page", () => {
  const css = read("components/canvas/canvas.css");
  const kit = read("components/canvas/kit.tsx");

  it("lets a finished rise leave no transform behind (it would trap every fixed child)", () => {
    expect(css).toContain(".cv-rise > * { animation: cv-rise .6s cubic-bezier(.22,1,.36,1) backwards; }");
    expect(css).not.toMatch(/\.cv-rise > \* \{[^}]*\bboth\b/);
  });

  it("hides a closed sheet or panel, not only moves it away", () => {
    expect(css).toContain(".cv-sheet, .cv-panel { visibility: hidden;");
    expect(css).toContain('.cv-sheet[data-open="true"], .cv-panel[data-open="true"] { visibility: visible;');
  });

  it("portals sheets, panels, morphs, the tray, the toast, the + menu and the amount sheet to <body>", () => {
    expect(kit).toContain("createPortal(children, document.body)");
    for (const fn of ["CanvasSheet", "CanvasPanel", "CanvasMorph", "CanvasTray", "CanvasToast", "CanvasPlusMenu"]) {
      const body = kit.slice(kit.indexOf(`export function ${fn}(`));
      expect(body.slice(0, body.indexOf("\n}\n"))).toContain("<CanvasPortal>");
    }
    expect(read("components/kitchen/amount-sheet-ui.tsx")).toContain("<CanvasPortal>");
  });
});

describe("the font", () => {
  it("declares Plus Jakarta Sans' whole axis, so the canvas's 700 and 800 render", () => {
    expect(read("lib/font.ts")).toContain('weight: "200 800"');
  });
});

describe("the installed app's short launch window", () => {
  it("measures the gap between the window and the screen, in either orientation, capped", async () => {
    const { launchGap } = await import("@web-console-next/components/kitchen/launch-viewport");
    expect(launchGap({ innerHeight: 792, screenW: 393, screenH: 852, portrait: true })).toBe(60);
    expect(launchGap({ innerHeight: 852, screenW: 393, screenH: 852, portrait: true })).toBe(0);
    expect(launchGap({ innerHeight: 333, screenW: 393, screenH: 852, portrait: false })).toBe(60);
    expect(launchGap({ innerHeight: 600, screenW: 393, screenH: 852, portrait: true })).toBe(0);
  });

  it("moves the tab bar, the + and the sheets down by that gap", () => {
    expect(read("styles/globals.css")).toContain("--cp-bar-bottom: calc(14px - var(--cp-launch-gap, 0px));");
    expect(read("components/canvas/canvas.css")).toContain(".cv-sheet, .cv-panel { bottom: calc(0px - var(--cp-launch-gap, 0px)); }");
    expect(read("components/kitchen/launch-viewport.ts")).toContain('root.style.setProperty("--cp-launch-gap", `${gap}px`);');
  });
});

describe("the dark tray in dark mode", () => {
  it("is ink in light and a raised grey in dark, never white", () => {
    const css = read("styles/globals.css");
    expect(css).toContain("--cp-tray: 23.5 36.5% 12.4%;");
    expect((css.match(/--cp-tray: 0 0% 16.5%;/g) ?? []).length).toBe(2);
    const tray = read("components/kitchen/kitchen-tick-ui.tsx");
    expect(tray).toContain("bg-[hsl(var(--cp-tray))] p-2 text-[hsl(var(--cp-on-tray))]");
    expect(tray).not.toMatch(/data-pick-tray[^>]*bg-foreground/);
    expect(read("components/canvas/canvas.css")).not.toContain("background: hsl(var(--foreground)); color: hsl(var(--background));");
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
    const money = read("components/kitchen/canvas-money-ui.tsx");
    expect(money).toContain('label="Details" onClose={() => setDetail(null)}>');
    expect(money).toContain('label="Settle up" onClose={() => setSt((cur) => ({ ...cur, on: false }))}>');
  });
});

describe("performance", () => {
  const css = read("components/canvas/canvas.css");

  it("grows a morph with transform and opacity only, never clip-path", () => {
    const morph = css.slice(css.indexOf(".cv-morph {"), css.indexOf(".cv-morph .cv-in"));
    expect(morph).not.toMatch(/clip-path\s*:/);
    expect(morph).toContain("will-change: transform, opacity;");
  });

  it("doesn't rise sections under a page transition, and drops full-screen blur", () => {
    expect(css).toContain("html[data-vt] .cv-rise > * { animation: none; }");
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
