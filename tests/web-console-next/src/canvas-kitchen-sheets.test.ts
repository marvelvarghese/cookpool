import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import type { CookNowEntry, KitchenItem } from "@saas/contracts/kitchen";
import { amountAddLabel, amountBar, cookListRows, sessionWithPicks, shopButton, toBuyRows } from "@web-console-next/components/kitchen/kitchen-sheets";
import type { NeedGroup } from "@web-console-next/components/kitchen/shopping-list";

// cookpool-canvas CV-6: Kitchen's sheets and tray, exactly the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src/components`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

describe("the amount sheet (CV-6)", () => {
  const ui = read("kitchen/amount-sheet-ui.tsx");

  it("reads before → after, with the bar of what was bought", () => {
    const bar = amountBar({ qtyLeftMilli: 1_000_000, qtyBoughtMilli: 2_000_000, dimension: "volume" }, 250_000);
    expect(bar.pctNow).toBe("50%");
    expect(bar.pctAfter).toBe("37.5%");
    expect(bar.left).not.toBe(bar.after);
    expect(amountBar({ qtyLeftMilli: 100, qtyBoughtMilli: 1000, dimension: "count" }, 5000).pctAfter).toBe("0%");
  });

  it("is the board's: 60px tile, the bar, the unit switch, − number +, Remove / Update", () => {
    expect(ui).toContain('aria-label="How much did you use"');
    expect(ui).toContain("tile={60}");
    expect(ui).toContain("{bar.left} → ");
    expect(ui).toContain("data-amount-bar");
    expect(ui).toContain("<SheetMeasureBoxes");
    expect(read("kitchen/measure-box-ui.tsx")).toContain('aria-label="Unit"');
    expect(ui).toContain("h-16 w-16 rounded-[22px]");
    expect(ui).toContain("text-5xl font-extrabold");
    expect(amountAddLabel(true)).toBe("Update");
    expect(amountAddLabel(false)).toBe("Add to used");
  });
});

describe("the tray (CV-6)", () => {
  const tray = read("kitchen/kitchen-tick-ui.tsx");
  const page = read("kitchen/pantry-new-ui.tsx");

  it("is n picked · Log · Cook, and n picked shows only the picks", () => {
    expect(tray).toContain('aria-label="Show selected"');
    expect(tray).toContain("h-[56px] items-center gap-1.5 rounded-full border border-[var(--sw-line-strong)] bg-[var(--sw-bg)]");
    expect(page).toContain("onShow={() => setOnlyPicked(true)}");
    expect(page).toContain("Showing {pickedRows.length} picked");
  });

  it("carries the picks into a cooking session at their amounts", () => {
    const item = { id: "itm_1", name: "Rice", dimension: "mass", qtyLeftMilli: 1_000_000, qtyBoughtMilli: 1_000_000, measures: [], pantry: { kind: "personal" } } as unknown as KitchenItem;
    const s = sessionWithPicks(null, [{ item, qtyMilli: 150_000, measure: null }], new Date("2026-11-25T10:00:00Z"));
    expect(s.lines.map((l) => l.key)).toEqual(["i:itm_1"]);
    const again = sessionWithPicks(s, [{ item, qtyMilli: 999_000, measure: null }], new Date());
    expect(again.lines).toHaveLength(1);
    expect(page).toContain("onCook={cookPicks}");
    expect(page).toContain("router.push(SESSION_PATH)");
  });
});

describe("To buy and the cook list (CV-6)", () => {
  const group = (key: string, title: string, got: boolean): NeedGroup => ({
    key, title, sub: "", done: "", canEdit: true, pantry: {} as NeedGroup["pantry"],
    rows: [{ key: `${key}:milk`, id: "shp_1", source: "hand", name: "Milk", always: false, dot: null, fact: "You", qtyMilli: 1000, unit: "L", got }],
  });

  it("lists every line flat, amount · why, naming the pantry when there are several", () => {
    expect(toBuyRows([group("personal", "Mine", false)])[0]!.line).toMatch(/· You$/);
    expect(toBuyRows([group("a", "Mine", false), group("b", "Flat 4B", true)])[1]!.line).toMatch(/You · Flat 4B$/);
    expect(shopButton(0)).toEqual({ label: "Tick what you got", ready: false });
    expect(shopButton(2)).toEqual({ label: "Got 2 · add prices", ready: true });
  });

  it("opens from the basket as the kitchen sheet", () => {
    expect(read("kitchen/canvas-kitchen-ui.tsx")).toContain("onClick={onBuy}");
    expect(read("kitchen/canvas-kitchen-ui.tsx")).toContain('aria-haspopup="dialog"');
    expect(read("kitchen/to-buy-sheet-ui.tsx")).toContain('<CanvasPanel open={open} onClose={onClose} title="To buy">');
    expect(read("canvas/kit.tsx")).toContain("export function CanvasPanel");
  });

  it("gives Start to what you can make and + the missing thing otherwise", () => {
    const e = (missing: number, names: string[]) => ({ recipe: { id: `r${missing}`, name: "Dal", servesHalf: 8 }, match: { lines: 5, missing, missingNames: names }, forPortionsHalf: 6 }) as unknown as CookNowEntry;
    const entries = [e(0, []), e(1, ["Yogurt"])];
    expect(cookListRows(entries, "can")[0]).toMatchObject({ note: "Have all 5 · for 3", btn: "Start", tone: "get" });
    expect(cookListRows(entries, "one")[0]).toMatchObject({ note: "Missing yogurt · for 3", btn: "+ yogurt", tone: "owe", missing: "Yogurt" });
  });
});
