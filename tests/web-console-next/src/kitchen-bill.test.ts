import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { SPLIT_WAYS } from "@web-console-next/components/kitchen/expense-form";

// cookpool-masala TM-13: Paid a bill on one screen — the amount first, what for with its icon, the split as one row.
const page = readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/groups/[orgSlug]/expense/page.tsx`, "utf8");

describe("Paid a bill (TM-13)", () => {
  it("lists five ways to split, each in a line, By use sending groceries to a pantry", () => {
    expect(SPLIT_WAYS.map((w) => w.label)).toEqual(["Equally", "By exact amounts", "By percent", "By shares", "By use"]);
    for (const w of SPLIT_WAYS) expect(w.sub.length).toBeGreaterThan(10);
    expect(page).toContain('<Link href="/pantry/run?from=list"');
  });

  it("puts the amount first, then what it was for with its icon", () => {
    expect(page.indexOf('data-field="amount"')).toBeLessThan(page.indexOf('data-field="title"'));
    expect(page).toContain("<FoodIcon name={billIconFor(form.title)} size={22} tile={36} />");
    expect(page).toContain(">Paid a bill<");
  });

  it("makes Split one row that opens the list, starting on Equally", () => {
    expect(page).toContain("onClick={() => setWaysOpen(true)}");
    expect(page).toContain('<ul role="radiogroup" aria-label="How to split"');
    expect(page).toContain('?? "Equally"');
    expect(page).not.toContain("<Segmented");
  });
});
