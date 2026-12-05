import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import * as Kit from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-2: the canvas kit, one piece per thing the boards repeat.
const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const h = React.createElement;
const src = `${cwd()}/../../apps/web-console-next/src`;

describe("the canvas kit (CV-2)", () => {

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

  it("draws food tiles, faces and the three buttons", () => {
    expect(r(h(Kit.CanvasFoodTile, { name: "milk" }))).toContain('data-food-tile="milk"');
    expect(r(h(Kit.CanvasFace, { name: "anu", me: true }))).toContain(">A<");
    for (const kind of ["primary", "quiet", "chip"] as const) expect(r(h(Kit.CanvasButton, { kind }, "Go"))).toContain(`data-cv="button-${kind}"`);
  });
});
