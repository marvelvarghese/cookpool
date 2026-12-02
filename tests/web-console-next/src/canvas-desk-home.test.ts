import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-5: Home is two columns at 1024px and wider, unchanged at 375px.
const src = `${cwd()}/../../apps/web-console-next/src/components/kitchen`;
const home = readFileSync(`${src}/new-home-ui.tsx`, "utf8");

describe("Home inside the SplitEco center column (TSK-5)", () => {
  const order = (names: string[]) => names.map((n) => home.indexOf(n));

  it("places switcher, search, actions and Cook tonight before Up for grabs and Needs you", () => {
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

  it("renders a single clean vertical feed inside the SplitEco 3-column shell", () => {
    expect(home).toContain('className="cv-rise flex flex-col gap-3"');
    const ordered = order(["<HomeKitchenSwitch", "<HomeSearch", "<HomeQuickActions", "<ResumeStrip", "<HomeCookTonight", "<UpForGrabs", "<NeedsYou"]);
    expect([...ordered].sort((a, b) => a - b)).toEqual(ordered);
  });
});
