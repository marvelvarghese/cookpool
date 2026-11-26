import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import type { StaplePantry } from "@saas/contracts/kitchen";
import {
  UNIT_SUBTITLES,
  customMeasureBases,
  customMeasureExample,
  measureEquivalence,
  measureShortSize,
  readCustomMeasure,
} from "@web-console-next/components/kitchen/measure-box";
import { ALL_LIST_UNITS, extraRow, runView } from "@web-console-next/components/kitchen/list-run";
import { ME, NAMES } from "./kitchen-pantry-fixtures";

const SRC = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");

describe("custom measurement box logic (all four dimensions)", () => {
  it("offers matching base units per dimension — never hardcoding grams", () => {
    expect(customMeasureBases("mass").map((b) => b.unit)).toEqual(["g", "kg"]);
    expect(customMeasureBases("volume").map((b) => b.unit)).toEqual(["ml", "L"]);
    expect(customMeasureBases("count").map((b) => b.unit)).toEqual(["pcs"]);
    expect(customMeasureBases("pack").map((b) => b.unit)).toEqual(["pack"]);
    expect(customMeasureExample("mass").word).toBe("katori");
    expect(customMeasureExample("volume").word).toBe("glass");
    expect(customMeasureExample("pack").word).toBe("slice");
    expect(customMeasureExample("count").word).toBe("tray");
    expect(UNIT_SUBTITLES.kg).toBe("kilograms");
  });

  it("parses mass in g and kg, volume in ml and L, count in pcs, and pack as whole counts", () => {
    expect(readCustomMeasure("mass", "katori", "150", [], "g")).toEqual({
      ok: true,
      input: { one: "katori", many: "katoris", count: 1, amountMilli: 150_000 },
      id: "m:katori",
    });
    expect(readCustomMeasure("mass", "bag", "2", [], "kg")).toEqual({
      ok: true,
      input: { one: "bag", many: "bags", count: 1, amountMilli: 2_000_000 },
      id: "m:bag",
    });
    expect(readCustomMeasure("volume", "glass", "250", [], "ml")).toEqual({
      ok: true,
      input: { one: "glass", many: "glasses", count: 1, amountMilli: 250_000 },
      id: "m:glass",
    });
    expect(readCustomMeasure("volume", "bottle", "1.5", [], "L")).toEqual({
      ok: true,
      input: { one: "bottle", many: "bottles", count: 1, amountMilli: 1_500_000 },
      id: "m:bottle",
    });
    expect(readCustomMeasure("count", "tray", "12", [], "pcs")).toEqual({
      ok: true,
      input: { one: "tray", many: "trays", count: 1, amountMilli: 12_000 },
      id: "m:tray",
    });
    expect(readCustomMeasure("pack", "slice", "16", [])).toEqual({
      ok: true,
      input: { one: "slice", many: "slices", count: 16, amountMilli: 1_000 },
      id: "m:slice",
    });
  });

  it("validates pack whole numbers, duplicates, empty inputs and max count", () => {
    expect(readCustomMeasure("pack", "slice", "16.5", [])).toEqual({
      ok: false,
      problem: "Enter a whole number like 16",
    });
    expect(readCustomMeasure("mass", "", "", [])).toEqual({ ok: false, problem: null });
    expect(readCustomMeasure("mass", "", "100", [])).toEqual({ ok: false, problem: "Name the measure" });
    expect(readCustomMeasure("mass", "bowl", "0", [])).toEqual({ ok: false, problem: "Say how much one is" });
    expect(readCustomMeasure("pack", "slice", "0", [])).toEqual({ ok: false, problem: "Say how many in 1 pack" });
    const dup = readCustomMeasure("mass", "Bowl", "100", [{ one: "bowl", many: "bowls" }]);
    expect(dup.ok).toBe(false);
    expect(!dup.ok && dup.problem).toMatch(/Already counted in bowls/);
    const full = readCustomMeasure("mass", "scoop", "50", [
      { one: "a", many: "as" },
      { one: "b", many: "bs" },
      { one: "c", many: "cs" },
    ]);
    expect(full).toEqual({ ok: false, problem: "3 measures at most" });
  });

  it("formats equivalence and short subtitles cleanly per dimension", () => {
    expect(measureEquivalence({ one: "katori", many: "katoris", count: 1, amountMilli: 150_000 }, "mass")).toBe("1 katori ≈ 150 g");
    expect(measureEquivalence({ one: "bottle", many: "bottles", count: 1, amountMilli: 1_500_000 }, "volume")).toBe("1 bottle ≈ 1.5 L");
    expect(measureEquivalence({ one: "tray", many: "trays", count: 1, amountMilli: 12_000 }, "count")).toBe("1 tray = 12 pcs");
    expect(measureEquivalence({ one: "slice", many: "slices", count: 16, amountMilli: 1_000 }, "pack")).toBe("16 slices in a pack");
    expect(measureShortSize({ one: "slice", many: "slices", count: 16, amountMilli: 1_000 }, "pack")).toBe("16 / pack");
  });
});

describe("custom measurements in the Bought shopping run (ListRun)", () => {
  const MINE: StaplePantry = {
    owner: { kind: "personal" },
    currency: "INR",
    splitAmong: [],
    staples: [],
    isSet: true,
    items: [],
  };

  it("lets added items switch across all unit dimensions cleanly and carries custom measures in SavePlan", () => {
    const extra = extraRow("basmati rice", 0);
    const katori = { one: "katori", many: "katoris", count: 1, amountMilli: 150_000 };
    const v = runView({
      rows: [],
      extras: [extra],
      receipt: null,
      edits: {
        [extra.key]: {
          unit: "kg",
          price: "140",
          measures: [katori],
          measuresDimension: "mass",
        },
      },
      removed: new Set(),
      adjustIn: true,
      pantries: [MINE],
      meId: ME,
      names: NAMES,
      payer: null,
    });
    const row = v.sections[0]!.rows[0]!;
    expect(row.units).toEqual(ALL_LIST_UNITS);
    expect(row.unit).toBe("kg");
    // Switching pcs -> kg resets the ghost to 1 kg (never 0.001 kg).
    expect(row.qtyGhost).toBe("1");
    expect(row.qtyMilli).toBe(1_000_000);
    expect(row.allowCustomMeasures).toBe(true);
    expect(row.measures).toEqual([katori]);
    expect(v.plan!.purchase!.lines[0]).toMatchObject({ name: "Basmati rice", quantity: "1", unit: "kg", priceMinor: 14000 });
    expect(v.plan!.purchase!.measuresByIndex).toEqual({ 0: [katori] });
  });

  it("drops custom measures if the row unit switches to another dimension", () => {
    const extra = extraRow("milk", 0);
    const katori = { one: "katori", many: "katoris", count: 1, amountMilli: 150_000 };
    const v = runView({
      rows: [],
      extras: [extra],
      receipt: null,
      edits: {
        [extra.key]: {
          unit: "L",
          measures: [katori],
          measuresDimension: "mass",
        },
      },
      removed: new Set(),
      adjustIn: true,
      pantries: [MINE],
      meId: ME,
      names: NAMES,
      payer: null,
    });
    expect(v.sections[0]!.rows[0]!.measures).toEqual([]);
    expect(v.plan!.purchase!.measuresByIndex).toBeUndefined();
  });

  it("wires matching expanded box selectors into /pantry/new, ListRun and AmountSheet", () => {
    expect(read("app/(kitchen)/pantry/new/page.tsx")).toContain("<MeasureAccordionBox");
    expect(read("components/kitchen/list-run-ui.tsx")).toContain("<RowMeasureBox");
    expect(read("components/kitchen/list-run-data.ts")).toContain("measuresByIndex");
    expect(read("components/kitchen/amount-sheet-ui.tsx")).toContain("<SheetMeasureBoxes");
    expect(read("components/kitchen/pantry-new-ui.tsx")).toContain("onAddMeasure=");
  });
});
