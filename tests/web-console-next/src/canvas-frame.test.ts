import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-canvas CV-3: the quiet frame. Nothing over the page but the tab bar, the + and one toast line.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("the quiet frame (CV-3)", () => {

  it("puts one native floating toast banner at the top with Lucide semantic icons", () => {
    const css = read("components/canvas/canvas.css");
    expect(css).toMatch(/body\.cookpool-new \.toast-viewport \{ top: calc\(env\(safe-area-inset-top\) \+ 12px\); bottom: auto !important;/);
    expect(css).toContain("body.cookpool-new .toast-viewport > li:not(:last-child) { display: none; }");
    const toast = read("components/ui/toast.tsx");
    expect(toast).toContain('data-toast-body=""');
    expect(toast).toContain('data-toast-desc=""');
    expect(toast).toContain('from "lucide-react"');
  });

  it("turns the offline strip into that same top line", () => {
    expect(read("components/shell/offline-banner.tsx")).toContain('data-offline-banner=""');
    expect(read("components/canvas/canvas.css")).toMatch(/body\.cookpool-new \[data-offline-banner\] \{ position: fixed; top:/);
  });
});
