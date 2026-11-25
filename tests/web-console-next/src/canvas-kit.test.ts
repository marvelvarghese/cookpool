import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import * as Kit from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-2: the canvas kit, one piece per thing the boards repeat.
const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const h = React.createElement;
const src = `${cwd()}/../../apps/web-console-next/src`;
const noop = () => undefined;

describe("the canvas kit (CV-2)", () => {
  it("has every piece the Shared pieces board names", () => {
    for (const piece of ["CanvasScreen", "CanvasHeader", "CanvasBack", "CanvasCard", "CanvasSection", "CanvasRow", "CanvasFoodTile", "CanvasFace", "CanvasButton", "CanvasSegmented", "CanvasUnitSwitch", "CanvasStepper", "CanvasToggle", "CanvasRadioRows", "CanvasSheet", "CanvasMorph", "CanvasTray", "CanvasToast", "CanvasTabBar", "CanvasPlusMenu"]) {
      expect(typeof (Kit as Record<string, unknown>)[piece]).toBe("function");
    }
  });

  it("uses tokens only: no raw colours in the kit or its motion", () => {
    const kit = readFileSync(`${src}/components/canvas/kit.tsx`, "utf8");
    const css = readFileSync(`${src}/components/canvas/canvas.css`, "utf8");
    expect(kit).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
    expect(css).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
    expect(readFileSync(`${src}/app/(kitchen)/layout.tsx`, "utf8")).toContain('import "@/components/canvas/canvas.css";');
  });

  it("honours reduced motion through the app's global rule", () => {
    expect(readFileSync(`${src}/styles/globals.css`, "utf8")).toContain("prefers-reduced-motion: reduce");
  });

  it("draws a row with its amount in colour and in words", () => {
    const out = r(h(Kit.CanvasRow, { title: "Anu", caption: "Flat 4B", amount: "₹1,240", word: "gets you", tone: "get", href: "/money/p/anu" }));
    expect(out).toContain('data-cv="row"');
    expect(out).toContain(">Anu<");
    expect(out).toContain(">gets you<");
    expect(out).toContain("--cp-owed");
    expect(out).toContain('href="/money/p/anu"');
  });

  it("steps − n + and stops at its floor", () => {
    const out = r(h(Kit.CanvasStepper, { value: 0, onChange: noop, label: "katori", big: true }));
    expect(out).toContain('data-cv="stepper-big"');
    expect(out).toMatch(/aria-label="Less katori"[^>]*disabled/);
    expect(out).toContain(">0<");
  });

  it("marks the chosen segment, unit and radio row", () => {
    const seg = r(h(Kit.CanvasSegmented, { label: "Show", options: [{ value: "people", label: "People" }, { value: "groups", label: "Groups" }], value: "groups", onChange: noop }));
    expect(seg).toContain("translateX(100%)");
    expect(seg).toMatch(/aria-checked="true"[^>]*>Groups</);
    expect(r(h(Kit.CanvasUnitSwitch, { units: ["g", "kg"], value: "kg", onChange: noop }))).toMatch(/aria-checked="true"[^>]*>kg</);
    const radio = r(h(Kit.CanvasRadioRows, { label: "How to split", options: [{ value: "equal", label: "Equally" }, { value: "exact", label: "Exact amounts" }], value: "equal", onChange: noop }));
    expect((radio.match(/aria-checked="true"/g) ?? []).length).toBe(1);
    expect(r(h(Kit.CanvasToggle, { checked: true, onChange: noop, label: "Simplify debts" }))).toContain('role="switch" aria-checked="true"');
  });

  it("keeps a closed sheet, morph and tray off the page", () => {
    expect(r(h(Kit.CanvasSheet, { open: false, onClose: noop, title: "Who ate" }, "x"))).toContain('aria-hidden="true" data-cv="sheet" data-open="false"');
    expect(r(h(Kit.CanvasMorph, { open: false, from: { x: 20, y: 300, w: 335, h: 64 }, label: "Anu" }, "x"))).toContain("transform-origin:188px 332px");
    expect(Kit.morphClip({ x: 20, y: 300, w: 335, h: 64 })).toBe("inset(300px calc(100% - 355px) calc(100% - 364px) 20px round 24px)");
    expect(r(h(Kit.CanvasTray, { count: 0 }, "x"))).toContain('data-open="false"');
    expect(Kit.morphClip(null)).toBe("inset(0 0 0 0 round 0px)");
  });

  it("stretches the active tab into a pill and turns the + into a close", () => {
    const tabs = [{ href: "/home", label: "Home", icon: null }, { href: "/pantry", label: "Kitchen", icon: null }];
    const out = r(h(Kit.CanvasTabBar, { tabs, active: "/pantry", plusOpen: true, onPlus: noop }));
    expect(out).toMatch(/aria-current="page" aria-label="Kitchen" class="cv-tab" href="\/pantry"/);
    expect(out).toContain('aria-label="Close" aria-expanded="true"');
    expect(r(h(Kit.CanvasPlusMenu, { open: true, items: [{ label: "Paid a bill", icon: "dal", href: "/expense" }], onClose: noop }))).toContain('data-food-icon="dal"');
  });

  it("draws food tiles, faces and the three buttons", () => {
    expect(r(h(Kit.CanvasFoodTile, { name: "milk" }))).toContain('data-food-tile="milk"');
    expect(r(h(Kit.CanvasFace, { name: "anu", me: true }))).toContain(">A<");
    for (const kind of ["primary", "quiet", "chip"] as const) expect(r(h(Kit.CanvasButton, { kind }, "Go"))).toContain(`data-cv="button-${kind}"`);
  });
});
