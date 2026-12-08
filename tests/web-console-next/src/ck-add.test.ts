import { KITCHEN_CATALOGUE } from "@web-console-next/components/ks-pantry/catalogue";
import {
  CK_ADD_SNAP_Y,
  buildInitialAddRows,
  camHeightFor,
  commitRowNumericField,
  editRowNumericField,
  filterAddRows,
  mergeDetectedRows,
  nextSnapFromDrag,
  nextSnapFromWheel,
  toKsAddDrafts,
} from "@web-console-next/components/ks-pantry/ck-add";

describe("Camera-first Add page helpers (CK-4)", () => {
  it("floats recently used items to the top with a Recent tag", () => {
    const rows = buildInitialAddRows(KITCHEN_CATALOGUE, ["Olive Oil", "Fresh Milk"]);
    expect(rows[0]?.name).toBe("Olive Oil");
    expect(rows[0]?.tag).toBe("Recent");
    expect(rows[1]?.name).toBe("Fresh Milk");
    expect(rows[1]?.tag).toBe("Recent");
    expect(rows[2]?.tag).toBe("");
  });

  it("filters rows by name or category", () => {
    const rows = buildInitialAddRows(KITCHEN_CATALOGUE);
    expect(filterAddRows(rows, "paneer").map((r) => r.name)).toContain("Paneer Block");
    expect(filterAddRows(rows, "grains").every((r) => r.category === "Grains")).toBe(true);
  });

  it("merges detected items, marks them checked, and moves them to the top", () => {
    const rows = buildInitialAddRows(KITCHEN_CATALOGUE);
    const merged = mergeDetectedRows(
      rows,
      [
        { name: "Paneer Block", category: "Dairy & Eggs", unit: "g", qty: 400, price: 220 },
        { name: "Truffle Oil", category: "Pantry", unit: "ml", qty: 250, price: 650 },
      ],
      true,
    );
    expect(merged[0]?.name).toBe("Truffle Oil");
    expect(merged[0]?.checked).toBe(true);
    expect(merged[0]?.tag).toBe("Receipt");
    expect(merged[1]?.name).toBe("Paneer Block");
    expect(merged[1]?.qty).toBe(400);
    expect(merged[1]?.price).toBe(220);
    expect(merged[1]?.checked).toBe(true);
  });

  it("computes camera height and 3-snap drawer transitions", () => {
    expect(camHeightFor(0)).toBe(224);
    expect(camHeightFor(CK_ADD_SNAP_Y.rest)).toBe(224);
    expect(camHeightFor(CK_ADD_SNAP_Y["cam-max"])).toBe(468);

    expect(nextSnapFromDrag(294, 294, 0, false, "rest")).toBe("full");
    expect(nextSnapFromDrag(0, 0, 0, false, "full")).toBe("rest");
    expect(nextSnapFromDrag(294, 200, -94, true, "rest")).toBe("full");
    expect(nextSnapFromDrag(294, 380, 86, true, "rest")).toBe("cam-max");

    expect(nextSnapFromWheel(20, true, "rest")).toBe("full");
    expect(nextSnapFromWheel(-20, true, "full")).toBe("rest");
    expect(nextSnapFromWheel(-20, true, "rest")).toBe("cam-max");
    expect(nextSnapFromWheel(-20, false, "full")).toBeNull();
  });

  it("converts checked rows with kitchen units (cup/tbsp/tsp) into KsAddDrafts", () => {
    const rows = buildInitialAddRows(KITCHEN_CATALOGUE).slice(0, 2);
    rows[0] = { ...rows[0]!, checked: true, unit: "cup", qty: 2, price: 64 };
    const drafts = toKsAddDrafts(rows, "usr_1");
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.unit).toBe("ml");
    expect(drafts[0]?.qty).toBe(480);
    expect(drafts[0]?.boughtBy).toBe("usr_1");
  });

  it("allows clearing and replacing the first digit of qty and price without snap-back (CK-7)", () => {
    const row = buildInitialAddRows(KITCHEN_CATALOGUE)[0]!;
    // Backspacing the only/first digit leaves the field empty so the user can type a new first digit
    const clearedQty = editRowNumericField(row, "qty", "");
    expect(clearedQty.qtyText).toBe("");
    const replacedQty = editRowNumericField(clearedQty, "qty", "2.5");
    expect(replacedQty.qtyText).toBe("2.5");
    expect(replacedQty.qty).toBe(2.5);

    const clearedPrice = editRowNumericField(row, "price", "");
    expect(clearedPrice.priceText).toBe("");
    expect(clearedPrice.price).toBe(0);
    const replacedPrice = editRowNumericField(clearedPrice, "price", "185");
    expect(replacedPrice.priceText).toBe("185");
    expect(replacedPrice.price).toBe(185);

    // Committing an empty field on blur falls back cleanly
    expect(commitRowNumericField(clearedQty, "qty")).toMatchObject({ qty: 1, qtyText: "1" });
    expect(commitRowNumericField(clearedPrice, "price")).toMatchObject({ price: 0, priceText: "0" });
  });
});
