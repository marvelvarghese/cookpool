import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-8: the dish page — icon by the name, Cost · Makes · Each, Extras alone, Who ate in a sheet.
const page = readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/cook/page.tsx`, "utf8");

describe("the dish page (TM-8)", () => {
  it("puts the dish's food icon beside its name", () => {
    expect(page).toContain('<FoodIcon name={foodIconFor(name || "pot")} size={36} tile={56} />');
  });

  it("shows Cost · Makes · Each side by side, Makes with its − and +", () => {
    const strip = page.slice(page.indexOf('data-dish-strip=""'), page.indexOf("<ValueStepper", page.indexOf('data-dish-strip=""')));
    expect(strip).toContain(">Cost<");
    expect(strip).toContain(">Makes<");
    expect(strip).toContain(">Each<");
    expect(strip).toContain('aria-label="One portion fewer"');
    expect(strip).toContain('aria-label="One portion more"');
    expect(strip).toContain("totals.perPortionMinor");
    expect(page).toContain('label="Extras"');
  });

  it("makes Who ate a row that opens the per-person list in a sheet", () => {
    expect(page).toContain(">Who ate how much<");
    expect(page).toContain("onClick={() => setEatersOpen(true)}");
    expect(page).toMatch(/<Sheet open=\{eatersOpen\}[\s\S]*?<EaterList/);
  });
});
