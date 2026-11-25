import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import * as Kit from "@web-console-next/components/canvas/kit";

// cookpool-desktop DK-3: from 1024px sheets and panels are centred dialogs, the amount sheet and
// the + menu popovers by what was clicked; the phone (and the server render) stays as it was.
const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const h = React.createElement;
const src = `${cwd()}/../../apps/web-console-next/src`;
const css = readFileSync(`${src}/components/canvas/canvas.css`, "utf8");
const kit = readFileSync(`${src}/components/canvas/kit.tsx`, "utf8");
const amount = readFileSync(`${src}/components/kitchen/amount-sheet-ui.tsx`, "utf8");
const noop = () => undefined;
const desk = css.slice(css.indexOf("@media (min-width: 1024px)"));

describe("desktop dialogs (DK-3)", () => {
  it("keeps the phone markup below 1024px: no ×, no focus target, no popover", () => {
    const sheet = r(h(Kit.CanvasSheet, { open: true, onClose: noop, title: "Settle up" }, "body"));
    expect(sheet).toContain('data-cv="sheet"');
    expect(sheet).not.toContain('data-cv="close"');
    expect(sheet).not.toContain("tabindex");
    expect(sheet).toContain('<h2 class="mb-3 text-[18px] font-semibold">Settle up</h2>');
    const panel = r(h(Kit.CanvasPanel, { open: true, onClose: noop, title: "To buy", height: "86%" }, "x"));
    expect(panel).toContain("height:86dvh");
    expect(panel).not.toContain("tabindex");
    const menu = r(h(Kit.CanvasPlusMenu, { open: true, onClose: noop, items: [], anchor: { left: 10, top: 10, width: 200, height: 48 } }));
    expect(menu).toContain("!bottom-[calc(88px+env(safe-area-inset-bottom))]");
    expect(menu).not.toContain("cv-pop");
  });

  it("centres sheets (480) and panels (560) at radius 28 with a capped, scrolling height, only from 1024px", () => {
    expect(css).toContain("@media (min-width: 1024px)");
    expect(desk).toMatch(/\.cv-sheet \{ width: 480px; max-height: min\(86dvh/);
    expect(desk).toMatch(/\.cv-panel \{ width: 560px; height: auto !important; max-height/);
    expect(desk).toContain("border-radius: 28px");
    expect(desk).toContain("translate(-50%, -50%)");
    expect(desk).toMatch(/\.cv-sheet \.cv-handle, \.cv-panel \.cv-handle \{ display: none; \}/);
    // The phone's rules are untouched: bottom sheets rising from below.
    expect(css).toContain(".cv-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 71; max-height: 88dvh; overflow-y: auto; border-radius: 28px 28px 0 0;");
  });

  it("closes on Escape, the veil or the ×, keeps the Back step and holds the focus", () => {
    for (const piece of ["CanvasSheet", "CanvasPanel"]) {
      const body = kit.slice(kit.indexOf(`export function ${piece}(`), kit.indexOf(`export function ${piece}(`) + 1800);
      expect(body).toContain("useLayerBack(open, onClose)");
      expect(body).toContain("useDialogFocus(open && desk, ref)");
      expect(body).toContain('e.key === "Escape"');
      expect(body).toContain('className="cv-sheet-veil" onClick={onClose}');
    }
    expect(kit).toContain("<CanvasCloseX onClose={onClose} />");
    const hook = kit.slice(kit.indexOf("export function useDialogFocus"), kit.indexOf("export type CvAnchor"));
    expect(hook).toContain("(items()[0] ?? el).focus(");
    expect(hook).toContain('e.key !== "Tab"');
    expect(hook).toContain("opener?.focus(");
  });

  it("places a popover under what was clicked, above it near the bottom, inside the window", () => {
    const view = { w: 1280, h: 800 };
    expect(Kit.popoverStyle({ left: 100, top: 100, width: 120, height: 120 }, 360, view)).toEqual({ left: 16, top: 228, width: 360, maxHeight: 556 });
    expect(Kit.popoverStyle({ left: 1200, top: 600, width: 60, height: 60 }, 360, view)).toEqual({ left: 904, bottom: 208, width: 360, maxHeight: 576 });
  });

  it("anchors the amount sheet to the tapped tile, centred without one", () => {
    expect(amount).toContain("useDialogFocus(open && desk, ref)");
    expect(amount).toContain("popoverStyle(anchor, 360");
    expect(amount).toContain('pop ? "cv-sheet cv-pop text-foreground" : "cv-sheet text-foreground"');
    const pantry = readFileSync(`${src}/components/kitchen/pantry-new-ui.tsx`, "utf8");
    expect(pantry).toContain("setSheetAnchor(el ? anchorOf(el) : null)");
    expect(pantry).toContain("anchor={sheetAnchor}");
    expect(readFileSync(`${src}/components/kitchen/kitchen-grid-ui.tsx`, "utf8")).toContain("onPick(row, e.currentTarget)");
  });
});
