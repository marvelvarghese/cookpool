import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { NEW_HOME_SECTIONS } from "@web-console-next/components/kitchen/new-home";

// cookpool-canvas CV-3: the quiet frame. Nothing over the page but the tab bar, the + and one toast line.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("the quiet frame (CV-3)", () => {
  it("shows no install card on the new frame's Home; installing is You's row", () => {
    expect(NEW_HOME_SECTIONS).not.toContain("install");
    expect(read("components/kitchen/new-home-ui.tsx")).not.toContain("InstallCard");
    expect(read("components/kitchen/canvas-you-ui.tsx")).toContain("ROW_TITLE");
  });

  it("puts one toast at the top, title · description on one line", () => {
    const css = read("components/canvas/canvas.css");
    expect(css).toMatch(/body\.cookpool-new \.toast-viewport \{ top: calc\(env\(safe-area-inset-top\) \+ 12px\); bottom: auto !important;/);
    expect(css).toContain("body.cookpool-new .toast-viewport > li:not(:last-child) { display: none; }");
    expect(css).toContain("white-space: nowrap");
    expect(css).toContain('[data-toast-desc]::before { content: " · "');
    const toast = read("components/ui/toast.tsx");
    expect(toast).toContain('data-toast-body=""');
    expect(toast).toContain('data-toast-desc=""');
  });

  it("turns the offline strip into that same top line", () => {
    expect(read("components/shell/offline-banner.tsx")).toContain('data-offline-banner=""');
    expect(read("components/canvas/canvas.css")).toMatch(/body\.cookpool-new \[data-offline-banner\] \{ position: fixed; top:/);
  });

  it("keeps the kit's tab bar to the Main board: 66px, radius 24, the + a rounded square", () => {
    const kit = read("components/canvas/kit.tsx");
    expect(kit).toContain("flex h-[66px] flex-1 items-center gap-0.5 rounded-[24px]");
    expect(kit).toContain("h-[66px] w-[66px] shrink-0 items-center justify-center rounded-[24px]");
  });
});
