import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-2: the rail and the desktop frame. Components import the Link wrapper, so read their source.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");

describe("the desktop rail (DK-2)", () => {
  const rail = read("components/kitchen/desktop-rail.tsx");
  const layout = read("app/(kitchen)/layout.tsx");

  it("is a sticky 248px rail shown only from 1024px", () => {
    expect(rail).toContain("sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col");
    expect(rail).toContain("min-[1024px]:flex");
  });

  it("holds the four places, the + with its popover menu, the session bar and the avatar", () => {
    expect(rail).toContain("NEW_FRAME_TABS.map");
    expect(rail).toContain("CanvasRailItem");
    expect(rail).toContain("PLUS_MENU.map");
    expect(rail).toContain('role="menu"');
    expect(rail).toContain("left-[calc(100%+12px)]");
    expect(rail).toContain("<SessionBar rail />");
    expect(rail).toContain('href="/you"');
    expect(rail).toContain("<CanvasFace");
  });

  it("shows the admin console link to owners only", () => {
    expect(rail).toContain("{owner ? (");
    expect(rail).toContain('href="/account"');
    expect(rail).toContain('g.role === "owner"');
  });

  it("is mounted by the new frame, which lays out as a row from 1024px with the page capped at 1280px", () => {
    expect(layout).toContain("<DesktopRail onPickBill={pickBill} />");
    expect(layout).toContain("min-[1024px]:flex-row");
    expect(layout).toContain('"max-w-lg min-[1024px]:max-w-[1280px] min-[1024px]:flex-1"');
  });

  it("hides the floating tab bar, its + and menu, and the phone's session bar from 1024px", () => {
    const bar = read("components/kitchen/tab-bar.tsx");
    expect(bar.match(/min-\[1024px\]:hidden/g)?.length).toBe(4);
    expect(read("components/kitchen/cook-session-ui.tsx")).toContain("max-w-lg rounded-[18px] py-2 pl-2 pr-2 text-cp-cook-ink shadow-[0_8px_24px_rgba(23,32,27,0.28)] min-[1024px]:hidden");
  });

  it("reserves no tab bar room from 1024px", () => {
    const css = read("styles/globals.css");
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\[data-tabbar\] \{\s*--cp-bar-top: 0px;/);
  });
});

describe("the phone frame below 1024px is unchanged (DK-2, compacted by SF-2)", () => {
  it("keeps the floating bar's phone classes, with only a 1024px hide added", () => {
    const bar = read("components/kitchen/tab-bar.tsx");
    expect(bar).toContain(
      'className="fixed bottom-[var(--cp-bar-bottom)] left-3 min-[1024px]:hidden right-[calc(12px+var(--cp-bar-h)+8px)] z-40 mx-auto box-border h-[var(--cp-bar-h)] max-w-lg rounded-[20px] bg-cp-nav-bg px-1.5 shadow-[0_10px_30px_rgba(43,29,20,.10)]"',
    );
    expect(bar).toContain(
      'className="fixed bottom-[var(--cp-bar-bottom)] right-3 z-50 grid min-[1024px]:hidden h-[var(--cp-bar-h)] w-[var(--cp-bar-h)] place-items-center rounded-[20px] bg-primary',
    );
    expect(bar).toContain('style={{ bottom: "calc(var(--cp-bar-top) + 12px)" }}');
  });

  it("keeps the phone's tab bar room and page column", () => {
    const css = read("styles/globals.css");
    expect(css).toContain('[data-tabbar="shown"] {\n    --cp-tabbar-space: calc(var(--cp-bar-top) + 8px);');
    expect(css).toContain("--cp-bar-h: 68px;");
    expect(css).toContain("--cp-bar-h: 60px;");
    const layout = read("app/(kitchen)/layout.tsx");
    expect(layout).toContain("px-[var(--cp-gutter)] pt-[calc(env(safe-area-inset-top)+8px)] [--cp-gutter:14px]");
    expect(layout).toContain("{ready && !barHidden ? <KitchenTabBar");
  });

  it("puts every desktop change behind 1024px", () => {
    const rail = read("components/kitchen/desktop-rail.tsx");
    expect(rail).toContain("export const DESKTOP_MIN = 1024;");
    expect(rail).not.toMatch(/min-\[(?!1024px)\d+px\]/);
  });
});
