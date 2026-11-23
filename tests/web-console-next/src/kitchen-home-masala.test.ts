import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-17: Home as the canvas draws it.
const home = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/new-home-ui.tsx`, "utf8");
const parts = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/new-home-parts-ui.tsx`, "utf8");

describe("Home (TM-17)", () => {
  it("is the greeting and balance, the quick actions, Cook tonight, Up for grabs and Needs you", () => {
    for (const part of ["homeGreeting(name)", "<BalancePillLink />", "<HomeQuickActions />", "<HomeCookTonight", "<UpForGrabs meId={meId} names={names} />", "<NeedsYou"]) expect(home).toContain(part);
  });

  it("draws the quick actions as round food-icon tiles", () => {
    expect(parts).toContain('const HOME_FOOD: Partial<Record<string, FoodIconName>> = { scan: "receipt", cook: "pot", groceries: "basket" };');
    expect(parts).toContain('<span className="grid h-[70px] w-[70px] place-items-center rounded-full bg-card shadow-cp-card">');
  });
});
