import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-steady SF-2 & SF-3: fixed headers, scrollable content, unified Home/Kitchen switcher, compact density.
const root = `${cwd()}/../../apps/web-console-next/src`;
const layout = readFileSync(`${root}/app/(kitchen)/layout.tsx`, "utf8");

describe("cookpool-steady: fixed headers and inner scroll (SF-2)", () => {
  it("locks the new frame to h-dvh with <main> as the overflow-y-auto scroller", () => {
    expect(layout).toContain("flex h-dvh flex-col overflow-hidden");
    expect(layout).toContain("min-h-0 flex-1 overflow-y-auto overscroll-contain");
  });
});
