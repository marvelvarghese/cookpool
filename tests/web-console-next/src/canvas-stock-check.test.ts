import { readFileSync, existsSync } from "node:fs";

// cookpool-canvas CV-15: the stock check is StockCheck.dc.html.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");
const UI = read("components/kitchen/stock-check-canvas-ui.tsx");

describe("the stock check (StockCheck.dc.html)", () => {
  it("is the board's title, card and tall level", () => {
    expect(UI).toContain('"How much is really left?"');
    expect(UI).toContain("<KsPushedScreen");
    expect(UI).toContain("ks-dark:");
    expect(UI).toContain("h-[220px] w-24");
    expect(UI).toContain("rounded-[28px]");
    expect(UI).toContain('role="slider"');
    expect(UI).toContain("<FoodIcon name={icon} size={54} />");
  });

  it("reads the amount at the nearest mark, Full to Empty", () => {
    expect(UI).toContain("· about ${levelText(item, says)}");
    expect(UI).toContain("checkMarks(item)");
  });

  it("asks where the rest went, then Save", () => {
    expect(UI).toContain("The books say ${levelText(item, item.qtyLeftMilli)} · Where did the rest go?");
    expect(UI).toContain('role="radiogroup"');
    expect(UI).toContain("Save · ${diff.text} used");
    expect(UI).toContain("<KsButton");
  });

  it("keeps the PN-7 write, its options and the view-only line", () => {
    expect(UI).toContain("useCheckItem()");
    expect(UI).toContain("checkOptions(");
    expect(UI).toContain("checkAskNote(");
    expect(UI).toContain("MORE_TEXT");
    expect(UI).toContain("You only view");
  });

  it("replaces the pre-canvas screen, with tokens only", () => {
    expect(existsSync(`${SRC}/components/kitchen/stock-check-ui.tsx`)).toBe(false);
    expect(read("app/(kitchen)/pantry/[itemRef]/check/page.tsx")).toContain("<StockCheckCanvas ");
    // KS-16: only the KS kit's own dark surface, no colours of its own.
    expect(UI.replace(/ks-dark:bg-\[#121821\]/g, "").match(/#[0-9A-Fa-f]{3,8}\b/g)).toBeNull();
  });
});
