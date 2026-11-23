import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { BOUGHT_HREF, PLUS_MENU } from "@web-console-next/components/kitchen/nav";

// cookpool-masala TM-11: + → Bought is "What did you buy?" — the run, Scan the receipt first.
const ui = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/list-run-ui.tsx`, "utf8");

describe("What did you buy? (TM-11)", () => {
  it("is where the + menu's Bought goes: the run with nothing ticked", () => {
    expect(BOUGHT_HREF).toBe("/pantry/run?from=list");
    expect(PLUS_MENU.find((a) => a.id === "buy")!.href).toBe(BOUGHT_HREF);
  });

  it("is titled What did you buy? until lines are ticked, then the run with its count", () => {
    expect(ui).toContain('"What did you buy?"');
    expect(ui).toMatch(/view\.count > 0 \?[\s\S]*?Shopping run/);
  });

  it("draws each line with its food icon, in calm filled fields without borders", () => {
    expect(ui).toContain("<FoodIcon name={foodIconFor(row.name)} size={22} />");
    expect(ui).toContain('const BOX = "flex min-h-11 items-center rounded-xl border border-transparent bg-muted');
    expect(ui).not.toContain('"border-border"');
  });

  it("leads with Scan the receipt, the biggest card (TM-12), and keeps the reading screen's sweep", () => {
    expect(ui).toContain('data-scan-card=""');
    expect(ui).toContain(">Scan the receipt<");
    expect(ui).toContain("Items, amounts and prices fill in");
    const scan = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/receipt-scan-ui.tsx`, "utf8");
    expect(scan).toContain("Reading your receipt…");
  });
});
