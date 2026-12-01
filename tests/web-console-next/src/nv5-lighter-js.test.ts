import { existsSync, readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-native NV-5: each frame downloads only its own screens, and what
// only some moments need (the cooking bar, the old + Add sheet and sidebar,
// the badge's to-do count, the desktop pane, the tab warm-up, the admin ⌘K
// palette) loads when that moment comes. The build measures every tab and
// fails above its ceiling (scripts/bundle-budget.mjs, bundle-budget.json).

const APP = `${cwd()}/../../apps/web-console-next`;
const read = (p: string) => readFileSync(`${APP}/${p}`, "utf8");

describe("each frame downloads only its own tab", () => {
  it.each([
    ["src/app/(kitchen)/home/page.tsx", "today-home-page", "NewHome", "TodayHome"],
    ["src/app/(kitchen)/pantry/page.tsx", "today-pantry-page", "NewPantry", "TodaysPantry"],
    ["src/app/(kitchen)/you/page.tsx", "you-settings-ui", "CanvasYou", "YouSettings"],
  ])("%s", (file, old, fresh, today) => {
    const src = read(file);
    expect(src).toContain(`newFrame() ? <${fresh} /> : <${today} />`);
    expect(src).toContain(`import("@/components/kitchen/${old}")`);
    expect(src).not.toMatch(new RegExp(`^import .* from "@/components/kitchen/${old}";`, "m"));
    // Prod starts fetching its chunk the moment the page runs.
    expect(src).toContain("if (typeof window !== \"undefined\" && !newFrame()) void loadToday();");
  });

  it("the canvas You no longer imports today's You", () => {
    expect(read("src/components/kitchen/canvas-you-ui.tsx")).not.toContain('from "./you-settings-ui"');
    expect(read("src/components/kitchen/canvas-you-ui.tsx")).toContain('from "./you-me-ui"');
  });
});

describe("the kitchen layout carries only what every tab needs", () => {
  const layout = read("src/app/(kitchen)/layout.tsx");

  it("today's + Add sheet and sidebar are chunks, the sheet mounted the first time it is asked for", () => {
    expect(layout).not.toMatch(/^import \{ (AddSheet|KitchenSidebar) \} from/m);
    expect(layout).toContain('dynamic(() => import("@/components/kitchen/add-sheet")');
    expect(layout).toContain('dynamic(() => import("@/components/kitchen/sidebar")');
    expect(layout).toContain("{ready && addAsked ? <AddSheet");
  });

  it("the cooking bar is a storage check; its body (the cooking engine) loads when a session is kept", () => {
    const bar = read("src/components/kitchen/session-bar.tsx");
    expect(bar).not.toMatch(/from "\.\/cook-session"|cook-session-store|cook-session-ui/);
    expect(bar).toContain('import("./session-bar-body")');
    expect(bar).toContain("kept ? <SessionBarBody");
  });

  it("signing out clears cooking sessions by key, without the cooking engine", () => {
    const out = read("src/lib/sign-out.ts");
    expect(out).not.toContain("cook-session-store");
    expect(out).toContain("clearSessionKeys(window.localStorage, appConfig().storagePrefix)");
    expect(read("src/lib/cook-session-store.ts")).toContain("window.dispatchEvent(new Event(COOK_SESSION_CHANGE))");
  });

  it("the badge loads Home's to-do builder only when it has something to count", () => {
    const n = read("src/components/kitchen/notify-device.tsx");
    expect(n).not.toMatch(/^import \{ homeTodoCount \}/m);
    expect(n).toContain('import("./inbox")');
  });

  it("the tab warm-up's own code loads only once the phone is idle", () => {
    expect(layout).toContain('from "@/components/kitchen/warm-tabs-hook"');
    expect(read("src/components/kitchen/warm-tabs-hook.ts")).toContain('import("./warm-tabs")');
  });

  it("the desktop pane's screens load only at desktop", () => {
    const pane = read("src/components/kitchen/desk-pane-ui.tsx");
    expect(pane).not.toMatch(/^import DishPage/m);
    expect(pane).toContain('dynamic(() => import("@/app/(kitchen)/dishes/[dishRef]/page")');
  });

  it("the ⌘K palette is the admin console's, not around every page", () => {
    expect(read("src/app/providers.tsx")).not.toContain("CommandPaletteProvider");
    expect(read("src/app/(app)/layout.tsx")).toContain("<CommandPaletteProvider>");
  });
});

describe("the budget", () => {
  it("every build measures the three tabs (Money went, SX-2) and fails above a ceiling", () => {
    expect(read("package.json")).toContain('"build": "next build && node scripts/bundle-budget.mjs &&');
    const budget = JSON.parse(read("bundle-budget.json")) as { tabs: Record<string, { entry: string; ceilingKb: number; baselineKb: number }> };
    expect(Object.keys(budget.tabs).sort()).toEqual(["Home", "Kitchen", "You"]);
    for (const t of Object.values(budget.tabs)) {
      expect(t.entry).toMatch(/^\/\(kitchen\)\/\w+\/page$/);
      // A ceiling a few percent over NV-5's result, never far over main's before it.
      expect(t.ceilingKb).toBeLessThanOrEqual(Math.ceil(t.baselineKb * 1.03));
    }
    expect(existsSync(`${APP}/scripts/bundle-budget.mjs`)).toBe(true);
  });
});
