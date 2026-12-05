import { formatINR } from "@web-console-next/components/ks/format";
import { getItemIcon } from "@web-console-next/components/ks/item-icon";
import { avatarTone, initialsOf, KS_AVATAR_UNKNOWN } from "@web-console-next/components/ks/avatar";

// cookpool-shared-kitchen KS-2: the kit's pure rules (parity-inventory.md §1).

describe("formatINR", () => {
  it("shows whole rupees in the en-IN grouping by default", () => {
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(120)).toBe("₹120");
    expect(formatINR(123456)).toBe("₹1,23,456");
    expect(formatINR(1234567)).toBe("₹12,34,567");
    expect(formatINR(99.6)).toBe("₹100");
  });

  it("shows exactly two decimals with dec", () => {
    expect(formatINR(12, true)).toBe("₹12.00");
    expect(formatINR(1234.5, true)).toBe("₹1,234.50");
    expect(formatINR(33.333, true)).toBe("₹33.33");
  });

  it("takes numeric strings, and shows anything else as ₹0", () => {
    expect(formatINR("450")).toBe("₹450");
    expect(formatINR(null)).toBe("₹0");
    expect(formatINR(undefined)).toBe("₹0");
    expect(formatINR("abc")).toBe("₹0");
    expect(formatINR(Number.NaN, true)).toBe("₹0.00");
  });

  it("keeps the sign of a negative amount", () => {
    expect(formatINR(-250)).toBe("₹-250");
  });
});

describe("getItemIcon (the prototype's 11 rules, in order)", () => {
  it.each([
    ["Toned Milk", undefined, "milk"],
    ["Eggs (12)", undefined, "egg"],
    ["Olive Oil", undefined, "droplet"],
    ["Honey", undefined, "droplet"],
    ["Soy Sauce", undefined, "droplet"],
    ["Coffee Beans", undefined, "coffee"],
    ["Espresso", undefined, "coffee"],
    ["Salmon Fillet", undefined, "fish"],
    ["Fish curry cut", undefined, "fish"],
    ["Chicken Breast", undefined, "drumstick"],
    ["Minced meat", undefined, "drumstick"],
    ["Basmati Rice", undefined, "wheat"],
    ["Quinoa", undefined, "wheat"],
    ["Rolled Oats", undefined, "wheat"],
    ["Penne Pasta", undefined, "wheat"],
    ["Sourdough Bread", undefined, "croissant"],
    ["Cheddar Cheese", undefined, "sandwich"],
    ["Paneer", undefined, "sandwich"],
    ["Butter", undefined, "sandwich"],
    ["Greek Yogurt", undefined, "sandwich"],
    ["Spinach", "Produce", "leaf"],
    ["Spinach", "Grains", "package"],
    ["Salt", undefined, "package"],
  ] as const)("%s (%s) → %s", (name, category, icon) => {
    expect(getItemIcon(name, category).icon).toBe(icon);
  });

  it("checks the rules in order: a name rule wins over Produce, and milk over everything after it", () => {
    expect(getItemIcon("Milk chocolate bread", "Produce").icon).toBe("milk");
    expect(getItemIcon("Egg noodles with chicken").icon).toBe("egg");
    expect(getItemIcon("Coconut oil", "Produce").icon).toBe("droplet");
  });

  it("is case-insensitive and safe without a name", () => {
    expect(getItemIcon("MILK").icon).toBe("milk");
    expect(getItemIcon("").icon).toBe("package");
    expect(getItemIcon(null).icon).toBe("package");
  });

  it("gives each icon its tint, light and dark", () => {
    expect(getItemIcon("milk").tone).toBe("bg-sky-50 ks-dark:bg-sky-500/15 text-sky-600 ks-dark:text-sky-400");
    expect(getItemIcon("x", "Produce").tone).toContain("bg-emerald-50");
    expect(getItemIcon("x").tone).toBe("bg-slate-100 ks-dark:bg-white/10 text-slate-600 ks-dark:text-slate-300");
  });
});

describe("avatars", () => {
  it("colour members by index: you dark, then emerald, sky, amber, purple, cycling", () => {
    expect(avatarTone(0)).toContain("bg-[#0F172A]");
    expect(avatarTone(1)).toContain("bg-emerald-600");
    expect(avatarTone(2)).toContain("bg-sky-600");
    expect(avatarTone(3)).toContain("bg-amber-600");
    expect(avatarTone(4)).toContain("bg-purple-600");
    expect(avatarTone(5)).toBe(avatarTone(0));
    expect(avatarTone(-1)).toBe(KS_AVATAR_UNKNOWN);
    expect(avatarTone(null)).toBe(KS_AVATAR_UNKNOWN);
  });

  it("take up to two initials", () => {
    expect(initialsOf("Anu Mathew")).toBe("AM");
    expect(initialsOf("sreehari")).toBe("S");
    expect(initialsOf("  ")).toBe("?");
    expect(initialsOf(undefined)).toBe("?");
  });
});
