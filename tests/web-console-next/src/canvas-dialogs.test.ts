import { readFileSync } from "node:fs";
import { cwd } from "node:process";

const src = `${cwd()}/../../apps/web-console-next/src`;
const css = readFileSync(`${src}/components/canvas/canvas.css`, "utf8");
const kit = readFileSync(`${src}/components/canvas/kit.tsx`, "utf8");
const desk = css.slice(css.indexOf("@media (min-width: 768px)"));

describe("desktop dialogs (DK-3 / TSK-5 SplitEco modals)", () => {

  it("centres sheets (440) and panels (520) at SplitEco radius 6 with a capped, scrolling height from 768px", () => {
    expect(css).toContain("@media (min-width: 768px)");
    expect(desk).toMatch(/\.cv-sheet \{ width: 440px; max-height: min\(86dvh/);
    expect(desk).toMatch(/\.cv-panel \{ width: 520px; height: auto !important; max-height/);
    expect(desk).toContain("border-radius: 6px");
    expect(desk).toContain("translate(-50%, -50%)");
    expect(desk).toMatch(/\.cv-sheet \.cv-handle, \.cv-panel \.cv-handle \{ display: none; \}/);
    expect(css).toContain(".cv-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 71;");
  });

  it("closes on Escape, the veil or the ×, keeps the Back step and holds the focus", () => {
    for (const piece of ["CanvasSheet", "CanvasPanel"]) {
      const body = kit.slice(kit.indexOf(`export function ${piece}(`), kit.indexOf(`export function ${piece}(`) + 1800);
      expect(body).toContain("useLayerBack(open, onClose)");
      expect(body).toContain("useDialogFocus(open && desk, ref)");
      expect(body).toContain('e.key === "Escape"');
      expect(body).toContain('className="cv-sheet-veil" onClick={onClose}');
    }
    expect(kit).toContain('aria-label="Close" onClick={onClose}');
    const hook = kit.slice(kit.indexOf("export function useDialogFocus"), kit.indexOf("export type CvAnchor"));
    expect(hook).toContain("(items()[0] ?? el).focus(");
    expect(hook).toContain('e.key !== "Tab"');
    expect(hook).toContain("opener?.focus(");
  });
});
