import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-5: Home is two columns at 1024px and wider, unchanged at 375px.
const src = `${cwd()}/../../apps/web-console-next/src/components/kitchen`;
const home = readFileSync(`${src}/new-home-ui.tsx`, "utf8");

describe("Home on the desk (DK-5)", () => {
  const order = (names: string[]) => names.map((n) => home.indexOf(n));

  it("is two columns at 1024px: switcher, search, actions and Cook tonight left; Up for grabs and Needs you right", () => {
    expect(home).toContain("min-[1024px]:grid min-[1024px]:max-w-[1120px] min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]");
    const left = home.indexOf('data-home-col="left"');
    const right = home.indexOf('data-home-col="right"');
    expect(left).toBeGreaterThan(-1);
    expect(right).toBeGreaterThan(left);
    for (const i of order(["<HomeKitchenSwitch", "<HomeSearch", "<HomeQuickActions", "<ResumeStrip", "<HomeCookTonight"])) {
      expect(i).toBeGreaterThan(left);
      expect(i).toBeLessThan(right);
    }
    for (const i of order(["<UpForGrabs", "<NeedsYou"])) expect(i).toBeGreaterThan(right);
  });

  it("at 375px is the one column it was: the wrappers are display: contents, every desk class is behind min-[1024px]", () => {
    expect(home).toContain('className="cv-rise mx-auto flex max-w-[480px] flex-col gap-[18px] min-[1024px]:');
    const cols = home.match(/data-home-col="\w+" className="([^"]+)"/g) ?? [];
    expect(cols).toHaveLength(2);
    for (const c of cols) {
      const classes = (c.split('className="')[1] ?? "").replace(/"$/, "").split(" ");
      expect(classes[0]).toBe("contents");
      for (const k of classes.slice(1)) expect(k.startsWith("min-[1024px]:")).toBe(true);
    }
    const ordered = order(["<HomeKitchenSwitch", "<HomeSearch", "<HomeQuickActions", "<ResumeStrip", "<HomeCookTonight", "<UpForGrabs", "<NeedsYou"]);
    expect([...ordered].sort((a, b) => a - b)).toEqual(ordered);
  });
});
