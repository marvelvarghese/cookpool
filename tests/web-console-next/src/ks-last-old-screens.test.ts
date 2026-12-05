import { existsSync, readFileSync } from "node:fs";
import { cookLine, weekBars } from "@web-console-next/components/kitchen/you-canvas";

// cookpool-shared-kitchen KS-18: the last old screens in the KS kit, and the canvas You gone.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");

describe("the profile's cooking card (kept from CV-13)", () => {
  it("reads a cook's line", () => {
    expect(cookLine({ when: "yesterday", where: "Flat 4B", portions: "4 portions" })).toBe("Yesterday · Flat 4B · 4 portions");
  });
  it("draws the bars, this week in the accent", () => {
    const bars = weekBars([0, 2, 4]);
    expect(bars.map((b) => b.pct)).toEqual([8, 50, 100]);
    expect(bars.map((b) => b.now)).toEqual([false, false, true]);
  });
});

describe("KS-18 screens", () => {
  it.each([
    "components/kitchen/canvas-guided-ui.tsx",
    "components/kitchen/cooked-ui.tsx",
    "components/kitchen/notify-ui.tsx",
    "components/kitchen/community-profile-ui.tsx",
  ])("%s renders in KsPushedScreen with no dark: or enter animation", (f) => {
    const s = read(f);
    expect(s).toContain("KsPushedScreen");
    expect(s).not.toMatch(/(^|[\s"'`])dark:/);
    expect(s).not.toMatch(/\bcv-rise\b|\bscreen-enter\b/);
  });
  it("the guided step keeps its header fixed: the progress sits in the header slot", () => {
    expect(read("components/kitchen/canvas-guided-ui.tsx")).toContain("header=");
  });
  it("You's sub-pages and the assistants body sit in the pinned shell", () => {
    expect(read("components/ks/profile-ui.tsx")).toMatch(/function KsYouScreen[\s\S]*?<KsPushedScreen/);
    expect(read("components/kitchen/assistants-ui.tsx")).toContain("KS_SURFACE");
  });
  it("the canvas You and the unused canvas pieces are gone", () => {
    expect(existsSync(`${SRC}/components/kitchen/canvas-you-ui.tsx`)).toBe(false);
    const kit = read("components/canvas/kit.tsx");
    for (const gone of ["CanvasPage", "CanvasFootBar", "CanvasPushedHeader", "CanvasButton", "CanvasGroupCard", "CanvasNote", "CV_SCREEN_TITLE"]) expect(kit).not.toMatch(new RegExp(`export (function|const) ${gone}\\b`));
    expect(read("components/kitchen/sw-ui.tsx")).not.toMatch(/export const (ROUND_BTN|PILL_BTN|SW_PILL|SW_INPUT)\b/);
  });
});
