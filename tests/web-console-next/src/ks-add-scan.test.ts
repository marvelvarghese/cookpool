import {
  KITCHEN_CATALOGUE,
  configureDraft,
  createBody,
  draftOf,
  draftOfReceiptLine,
  filterCatalogue,
  listBody,
  mergeCatalogue,
  normalizeQty,
  noteWithTag,
} from "@web-console-next/components/ks-pantry/catalogue";

// cookpool-shared-kitchen KS-5: Add and scan's pure rules (parity-inventory.md §3.4–3.6).

describe("the catalogue", () => {
  it("ships the prototype's 28 staples", () => {
    expect(KITCHEN_CATALOGUE).toHaveLength(28);
  });
  it("merges past items it doesn't already have, once per name", () => {
    const merged = mergeCatalogue([
      { name: "fresh milk", category: "dairy", unit: "ml", quantity: 500, priceMinor: 3000 },
      { name: "Ghee", category: "dairy", unit: "g", quantity: 500, priceMinor: 32000 },
      { name: "ghee", category: "dairy", unit: "g", quantity: 1, priceMinor: 1 },
    ]);
    expect(merged).toHaveLength(29);
    expect(merged[28]).toMatchObject({ name: "Ghee", category: "Dairy & Eggs", unit: "g", defaultQty: 500, price: 320 });
  });
  it("filters by name or category", () => {
    expect(filterCatalogue(KITCHEN_CATALOGUE, "oil").map((c) => c.name)).toEqual(["Olive Oil", "Coconut Oil"]);
    expect(filterCatalogue(KITCHEN_CATALOGUE, "proteins")).toHaveLength(3);
    expect(filterCatalogue(KITCHEN_CATALOGUE, "zzz")).toHaveLength(0);
  });
});

describe("the configure step", () => {
  it("normalizes L and kg", () => {
    expect(normalizeQty(1.5, "L")).toEqual({ qty: 1500, unit: "ml" });
    expect(normalizeQty(2, "kg")).toEqual({ qty: 2000, unit: "g" });
    expect(normalizeQty(6, "pcs")).toEqual({ qty: 6, unit: "pcs" });
  });
  it("folds the tag into the note", () => {
    expect(noteWithTag("Breakfast", " for Sunday ")).toBe("Breakfast · for Sunday");
    expect(noteWithTag("", "")).toBeNull();
  });
  it("builds a group create body with the buyer", () => {
    const d = { ...draftOf(KITCHEN_CATALOGUE[0]!, "usr_b"), unit: "L" as const, qty: 1, tag: "Shared" };
    expect(createBody(d, { today: "2026-12-05", group: true, currency: "INR" })).toEqual({
      name: "Fresh Milk",
      category: "dairy",
      quantity: 1000,
      unit: "ml",
      priceMinor: 6400,
      currency: "INR",
      expiresOn: "2026-12-09",
      note: "Shared",
      paidBy: "usr_b",
    });
    expect(createBody(d, { today: "2026-12-05", group: false, currency: "INR" })).not.toHaveProperty("paidBy");
  });
  it("Configure \"{q}\" starts at 1 pcs, ₹100", () => {
    expect(configureDraft("Kimchi", null)).toMatchObject({ name: "Kimchi", unit: "pcs", qty: 1, price: 100, category: "Pantry" });
  });
  it("a list line is in thousandths", () => {
    expect(listBody({ ...configureDraft("Rice", null), qty: 1, unit: "kg" })).toEqual({ name: "Rice", qtyMilli: 1_000_000, unit: "g" });
  });
});

describe("receipt lines", () => {
  it("become queue drafts", () => {
    expect(draftOfReceiptLine({ text: "AVOCADO", name: "Avocados", quantity: 4, unit: "pcs", priceMinor: 28000, confidence: "sure" }, null)).toMatchObject({
      name: "Avocados",
      category: "Produce",
      qty: 4,
      price: 280,
      days: 4,
    });
    expect(draftOfReceiptLine({ text: " ", confidence: "check" }, null)).toBeNull();
  });
});
