import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-canvas CV-17: no new-frame route renders a pre-canvas screen.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("only the canvas (CV-17)", () => {
  it("has no sidebar in the new frame: one phone-wide column and the floating tab bar below 1024px (the rail from there, DK-2)", () => {
    const layout = read("app/(kitchen)/layout.tsx");
    expect(layout).toContain("<DesktopRail onPickBill={pickBill} />");
    expect(layout).toContain('<KitchenSidebar onAdd={openAdd} addOpen={addOpen} />');
    expect(layout).toContain('"max-w-lg min-[1024px]:max-w-[1280px]');
    const sidebar = read("components/kitchen/sidebar.tsx");
    expect(sidebar).not.toContain("newFrame");
    expect(sidebar).not.toContain("SessionBar");
    const bar = read("components/kitchen/tab-bar.tsx");
    const floating = bar.slice(bar.indexOf("function FloatingTabBar"));
    expect(floating).not.toContain("min-[900px]:hidden");
    expect(read("components/kitchen/session-bar.tsx")).not.toContain("useMinWidth");
    expect(read("components/kitchen/cook-session-ui.tsx")).not.toContain('placement === "sidebar"');
  });

  it("draws a join link's page as the Main board's Join, joining at once after sign-in", () => {
    const page = read("app/(kitchen)/join/[code]/page.tsx");
    expect(page).toContain("if (newFrame()) return <NewFrameJoin code={code} />;");
    expect(page).toContain("<CanvasJoinScreen code={code} auto={fromSignIn} />");
    const ui = read("components/kitchen/canvas-group-ui.tsx");
    expect(ui).toContain("export function CanvasJoinScreen");
    expect(ui).toContain('<h1 className={CV_SCREEN_TITLE}>Join a group</h1>');
    expect(ui).toContain("if (auto) router.replace(groupPageHref(r.data.slug));");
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
