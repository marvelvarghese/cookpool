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

describe("the installed app's launch", () => {
  it("re-measures the viewport after launch and on return, only when installed", () => {
    const hook = read("components/kitchen/launch-viewport.ts");
    expect(hook).toContain('window.matchMedia("(display-mode: standalone)").matches');
    expect(hook).toContain("window.scrollTo(window.scrollX, y + 1);");
    expect(hook).toContain('addEventListener("visibilitychange", onShow)');
    expect(read("app/(kitchen)/layout.tsx")).toContain("useLaunchViewport();");
  });
});
