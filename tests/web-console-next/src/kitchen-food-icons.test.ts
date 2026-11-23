import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FoodIcon } from "@web-console-next/components/kitchen/food-icon-ui";
import { BILL_CATEGORIES, FALLBACK_FOOD_ICON, FOOD_ICONS, billIconFor, foodIconFor, groupIconFor, type FoodIconName } from "@web-console-next/components/kitchen/food-icons";

describe("food icons (cookpool-masala TM-3)", () => {
  const names = Object.keys(FOOD_ICONS) as FoodIconName[];

  it("draws every icon as filled shapes on the 24 px grid, hidden from screen readers", () => {
    for (const name of names) {
      const html = renderToStaticMarkup(React.createElement(FoodIcon, { name }));
      expect(html).toContain('viewBox="0 0 24 24"');
      expect(html).toContain('aria-hidden="true"');
      expect((html.match(/<path /g) ?? []).length).toBe(FOOD_ICONS[name].shapes.length);
      for (const shape of FOOD_ICONS[name].shapes) expect(shape.f).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("puts an icon on its tinted tile when asked", () => {
    const html = renderToStaticMarkup(React.createElement(FoodIcon, { name: "rice", tile: 48, size: 30 }));
    expect(html).toContain('data-food-tile="rice"');
    expect(html).toContain("width:48px");
    expect(html).toContain("border-radius:16px");
    expect(html).toContain("var(--cp-accent-tint)");
  });

  it("names the icon for an item by its words", () => {
    const cases: [string, FoodIconName][] = [
      ["Rice", "rice"], ["Basmati rice 5kg", "rice"], ["Toor dal", "dal"], ["Amul milk", "milk"], ["Curd", "milk"],
      ["Eggs", "egg"], ["Onions", "onion"], ["Sunflower oil", "oil"], ["Ghee", "oil"], ["Paneer", "paneer"],
      ["Tomatoes", "tomato"], ["Palak", "veg"], ["Atta", "bread"], ["Masala chai", "curry"], ["LPG cylinder", "gas"],
    ];
    for (const [name, icon] of cases) expect([name, foodIconFor(name)]).toEqual([name, icon]);
    expect(foodIconFor("Dish soap")).toBe(FALLBACK_FOOD_ICON);
  });

  it("names a group's icon and falls back to the pot", () => {
    expect(groupIconFor("Flat 4B")).toBe("house");
    expect(groupIconFor("Sunday lunch")).toBe("plate");
    expect(groupIconFor("Office chai")).toBe("chai");
    expect(groupIconFor("Trek gang")).toBe("veg");
    expect(groupIconFor("The Sharmas")).toBe("pot");
  });

  it("gives every bill category an icon, and reads what a bill was for", () => {
    for (const c of BILL_CATEGORIES) expect(FOOD_ICONS[c.icon]).toBeDefined();
    expect(billIconFor("Zepto order")).toBe("basket");
    expect(billIconFor("Dinner at Meera's")).toBe("plate");
    expect(billIconFor("Gas cylinder")).toBe("gas");
    expect(billIconFor("Wifi")).toBe("receipt");
  });
});
