import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-2: the rail and the desktop frame. Components import the Link wrapper, so read their source.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("the SplitEco desktop shell and rail (TSK-5)", () => {
  const rail = read("components/kitchen/desktop-rail.tsx");
  const layout = read("app/(kitchen)/layout.tsx");

  it("renders SplitEco's 50px top bar, sticky 200px left nav, and 220px right aside", () => {
    expect(rail).toContain("export function DesktopTopBar");
    expect(rail).toContain("h-[50px] max-w-[1110px]");
    expect(rail).toContain("sticky top-0 hidden w-[200px] shrink-0 flex-col");
    expect(rail).toContain("md:flex");
    expect(rail).toContain("export function DesktopRightAside");
    expect(rail).toContain("w-[220px]");
  });

  it("holds the four places, kitchens list, quick add menu, and session bar", () => {
    expect(rail).toContain("NEW_FRAME_TABS.map");
    expect(rail).toContain("SideLink");
    expect(rail).toContain("PLUS_MENU.map");
    expect(rail).toContain('role="menu"');
    expect(rail).toContain("<SessionBar rail />");
    expect(rail).toContain('href: "/you"');
    expect(rail).toContain("<PatternAvatar");
  });

  it("shows the admin console link to owners only", () => {
    expect(rail).toContain("{owner ? (");
    expect(rail).toContain('href="/account"');
    expect(rail).toContain('g.role === "owner"');
  });

  it("mounts the 3-column SplitEco layout inside max-w-[1110px] with a bordered center column", () => {
    expect(layout).toContain("<DesktopTopBar />");
    expect(layout).toContain("<DesktopRail onPickBill={pickBill} />");
    expect(layout).toContain("<DesktopRightAside />");
    expect(layout).toContain("max-w-[1110px]");
    expect(layout).toContain("md:border-x md:border-[var(--sw-line)]");
  });

  it("hides the mobile tab bar from md (768px); KS-2 took the FAB away", () => {
    const bar = read("components/kitchen/tab-bar.tsx");
    expect(bar.match(/md:hidden/g)?.length).toBeGreaterThanOrEqual(1);
    expect(bar).toContain("grid-cols-4");
  });

  it("uses SplitEco's 768px desktop breakpoint", () => {
    expect(rail).toContain("export const DESKTOP_MIN = 768;");
    expect(layout).toContain("{ready && !barHidden ? <KitchenTabBar");
  });
});
