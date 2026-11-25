import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import * as Kit from "@web-console-next/components/canvas/kit";
import { parseSplitOpen, splitOpenValue, withSplitOpen } from "@web-console-next/components/canvas/split";

// cookpool-desktop DK-4: two panes. From 1024px a list beside the opened person or group, named
// in the address as ?open= (replace); Back and Escape close it. Below 1024px nothing changes.
const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const h = React.createElement;
const src = `${cwd()}/../../apps/web-console-next/src`;
const kit = readFileSync(`${src}/components/canvas/kit.tsx`, "utf8");
const money = readFileSync(`${src}/components/kitchen/canvas-money-ui.tsx`, "utf8");
const page = readFileSync(`${src}/app/(kitchen)/money/page.tsx`, "utf8");
const noop = () => undefined;
const split = kit.slice(kit.indexOf("export function CanvasSplit"), kit.indexOf("/** The morph: a full screen"));

describe("?open= (DK-4)", () => {
  it("reads kind:id and refuses anything else", () => {
    expect(parseSplitOpen("person:abc")).toEqual({ kind: "person", id: "abc" });
    expect(parseSplitOpen("group:g:1", ["person", "group"])).toEqual({ kind: "group", id: "g:1" });
    expect(parseSplitOpen("dish:1", ["person", "group"])).toBeNull();
    expect(parseSplitOpen("person:")).toBeNull();
    expect(parseSplitOpen(":x")).toBeNull();
    expect(parseSplitOpen(null)).toBeNull();
    expect(splitOpenValue({ kind: "person", id: "a" })).toBe("person:a");
    expect(splitOpenValue(null)).toBeNull();
  });

  it("sets and takes off ?open= keeping the rest of the address", () => {
    expect(withSplitOpen("/money", "person:a")).toBe("/money?open=person%3Aa");
    expect(withSplitOpen("/money?list=groups&open=person%3Aa#x", "group:b")).toBe("/money?list=groups&open=group%3Ab#x");
    expect(withSplitOpen("/money?list=groups&open=person%3Aa", null)).toBe("/money?list=groups");
  });
});

describe("CanvasSplit below 1024px (DK-4)", () => {
  it("renders the list alone, unchanged, and the morph stays the full-screen layer", () => {
    const list = h("main", { "data-cv": "screen" }, "list");
    expect(r(h(Kit.CanvasSplit, { open: "person:a", label: "Details" }, list))).toBe(r(list));
    const inSplit = r(h(Kit.CanvasSplit, { open: null, label: "Details" }, h(Kit.CanvasMorph, { open: true, from: null, label: "Details", onClose: noop }, "body")));
    const alone = r(h(Kit.CanvasMorph, { open: true, from: null, label: "Details", onClose: noop }, "body"));
    expect(inSplit).toBe(alone);
    expect(inSplit).toContain('data-cv="morph"');
    expect(inSplit).not.toContain("split");
  });
});

describe("CanvasSplit at 1024px and wider (DK-4)", () => {
  it("is a list of 380–440px beside a pane taking the rest, each scrolling on its own", () => {
    expect(split).toContain("const desk = useDesk();");
    expect(split).toContain("if (!desk) return <>{children}</>;");
    expect(split).toContain("grid-cols-[minmax(380px,440px)_minmax(0,1fr)]");
    expect(split).toMatch(/data-cv="split-list" className="[^"]*overflow-y-auto/);
    expect(split).toMatch(/data-cv="pane-morph" className="[^"]*absolute inset-0 overflow-y-auto/);
  });

  it("names what is open with a replace, never a push", () => {
    expect(split).toContain("window.history.replaceState(window.history.state");
    expect(split).not.toContain("pushState");
  });

  it("hands a morph inside it to the pane, closed by Back (useLayerBack) and Escape", () => {
    const morph = kit.slice(kit.indexOf("export function CanvasMorph"));
    expect(morph.indexOf("useLayerBack(open, onClose)")).toBeLessThan(morph.indexOf("if (pane) return <PaneMorph"));
    expect(split).toContain('e.key !== "Escape"');
    expect(split).toContain("createPortal(");
  });
});

describe("Money in two panes (DK-4)", () => {
  it("opens the person or group in the pane and names it as person:<id> or group:<id>", () => {
    expect(money).toContain("<CanvasSplit open={detail ? `${detail.kind}:${detail.id}` : null}");
    expect(money).toMatch(/<CanvasMorph open=\{st\.on\}/);
  });

  it("lands with ?open= open after a refresh", () => {
    expect(page).toContain('parseSplitOpen(params.get("open"), ["person", "group"])');
    expect(page).toContain('pane?.kind === "person" ? pane.id');
    expect(page).toContain('pane?.kind === "group" ? { id: pane.id, settle: false }');
  });
});
