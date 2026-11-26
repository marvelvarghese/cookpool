import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { countText } from "@web-console-next/components/kitchen/amount-sheet-ui";

// cookpool-masala TM-6: the amount sheet, the chip and the dark tray.
describe("the picked tray (TM-6)", () => {
  // Read, not rendered: the tray's module loads the toaster, which the tests' DOM types can't (as kitchen-picks.test.ts).
  const ui = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/kitchen-tick-ui.tsx`, "utf8");
  const tray = ui.slice(ui.indexOf("export function KitchenLogBar"));

  it("says how many are picked, and offers Log and Cook", () => {
    expect(tray).toContain('data-pick-tray=""');
    expect(tray).toContain("{lines.length}</span>");
    expect(tray).toContain(">picked</span>");
    expect(tray).toMatch(/aria-label=\{bar\.label\}[\s\S]*?>\s*Log\s*</);
    // CV-6: Cook carries the picks (no link to /cook).
    expect(tray).toContain("onClick={onCook}");
    expect(tray).not.toContain('href="/cook"');
    expect(tray).toContain("if (!bar) return null;");
  });
});

describe("the amount sheet (TM-6)", () => {
  it("writes a stepped count the box can read back", () => {
    expect(countText(2)).toBe("2");
    expect(countText(0.5)).toBe("0.5");
    expect(countText(1 / 3)).toBe("0.333");
  });

  it("has a box unit selector with custom measures, − number +, Update and Remove once picked, and no presets", () => {
    const ui = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/amount-sheet-ui.tsx`, "utf8");
    const boxes = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/measure-box-ui.tsx`, "utf8");
    expect(ui).toContain("<SheetMeasureBoxes");
    expect(boxes).toContain('role="radiogroup"');
    expect(boxes).toContain('aria-label="Unit"');
    expect(ui).toContain('aria-label="Less"');
    expect(ui).toContain('aria-label="More"');
    expect(ui).toContain("{amountAddLabel(picked)}");
    expect(ui).toMatch(/>\s*Remove\s*</);
    expect(ui).not.toMatch(/presets?\.map|PRESETS/);
  });

  it("opens from a tile, and a picked tile shows its amount chip", () => {
    const page = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/pantry-new-ui.tsx`, "utf8");
    expect(page).toContain("onPick={(r, el) => { setSheetAnchor(el ? anchorOf(el) : null); setSheetId(r.id); }}");
    expect(page).toContain("<AmountSheet");
    expect(page).toContain("chip: canPick && ticks.picked.has(r.id)");
  });
});
