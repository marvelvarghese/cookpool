import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-17: Home as the canvas draws it.
const home = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/new-home-ui.tsx`, "utf8");
const parts = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/new-home-parts-ui.tsx`, "utf8");

describe("Home (TM-17, rebuilt by cookpool-canvas CV-4)", () => {
  const canvas = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/canvas-home-ui.tsx`, "utf8");

  it("is the board's order: switcher, search, actions, the session, Cook tonight, Up for grabs, Needs you", () => {
    const order = ["<HomeKitchenSwitch", "<HomeSearch />", "<HomeQuickActions />", "<ResumeStrip", "<HomeCookTonight />", "<UpForGrabs meId={meId} names={names} />", "<NeedsYou"];
    const at = order.map((part) => home.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(home).not.toContain("homeGreeting");
    expect(home).not.toContain("BalancePillLink");
    expect(parts).not.toContain("export function HomeQuickActions");
  });

  it("draws the quick actions as 70px round food icons on their tints", () => {
    expect(canvas).toContain('const ACTION_FOOD: Record<HomeActionKey, FoodIconName> = { scan: "receipt", cook: "pot", groceries: "basket", split: "coins" };');
    expect(canvas).toContain('<span className="grid h-[70px] w-[70px] place-items-center rounded-full" style={{ background: ACTION_TINT[a.key] }}>');
  });
});
