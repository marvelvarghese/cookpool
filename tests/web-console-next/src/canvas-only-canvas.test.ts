import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-canvas CV-17: no new-frame route renders a pre-canvas screen.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("only the canvas (CV-17)", () => {
  it("uses the unified SplitEco desktop rail and mobile tab bar across all environments (TSK-5)", () => {
    const layout = read("app/(kitchen)/layout.tsx");
    expect(layout).toContain("<DesktopTopBar />");
    expect(layout).toContain("<DesktopRail onPickBill={pickBill} />");
    expect(layout).toContain("<DesktopRightAside />");
    expect(layout).toContain("max-w-[1110px]");
    const bar = read("components/kitchen/tab-bar.tsx");
    expect(bar).toContain("function SplitEcoTabBar");
    expect(bar).toContain("md:hidden");
    expect(read("components/kitchen/session-bar.tsx")).not.toContain("useMinWidth");
    expect(read("components/kitchen/cook-session-ui.tsx")).not.toContain('placement === "sidebar"');
  });

  it("draws Explore with the canvas kit", () => {
    const views = read("components/kitchen/explore-views.tsx");
    expect(views).toContain('data-explore="canvas"');
    expect(views).toContain("<CanvasSegmented");
    expect(views).toContain("<CanvasSwitchRow");
    expect(views).toContain("<CanvasLineTile icon={foodIconFor(r.name)} />");
    expect(views).not.toContain("KCard");
    expect(read("components/kitchen/explore-ui.tsx")).toContain("<CanvasBackButton onBack={back} />");
  });
});
