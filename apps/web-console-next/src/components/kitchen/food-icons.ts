// Food icons (cookpool-masala TM-3, the canvas's food set): one filled set on a
// 24 px grid, drawn as a few coloured shapes each, never emoji. Items, groups and
// bill categories all name an icon here, so every screen draws the same food.
// The colours are the food's own (rice is white, oil is gold); they do not follow
// the theme. The tile behind an icon does: `tint` names a theme token.

export interface FoodShape {
  /** An SVG path on the 24 px grid. */
  d: string;
  /** Its fill. */
  f: string;
}

export type FoodTint = "t1" | "t2" | "get" | "owe" | "blue" | "pink" | "neutral";

export interface FoodIconDef {
  shapes: readonly FoodShape[];
  tint: FoodTint;
}

const BOWL = "M2 11h20a10 8 0 01-20 0z";

export const FOOD_ICONS = {
  rice: { tint: "t1", shapes: [{ d: BOWL, f: "#E0582C" }, { d: "M4 11a8 5 0 0116 0z", f: "#FFFFFF" }] },
  dal: { tint: "t2", shapes: [{ d: BOWL, f: "#E0582C" }, { d: "M4 11a8 4 0 0116 0z", f: "#F2B544" }] },
  curry: { tint: "t1", shapes: [{ d: BOWL, f: "#B8692E" }, { d: "M4 11a8 4 0 0116 0z", f: "#D9481F" }] },
  milk: { tint: "blue", shapes: [{ d: "M9 2h6v3l2 3v13a1 1 0 01-1 1H8a1 1 0 01-1-1V8l2-3z", f: "#FFFFFF" }, { d: "M9 2h6v3H9zM7 12h10v5H7z", f: "#4A90D9" }] },
  egg: { tint: "neutral", shapes: [{ d: "M12 2c4 0 7 6 7 11a7 7 0 01-14 0c0-5 3-11 7-11z", f: "#F7E3C2" }, { d: "M10 9a1.5 2 0 110 .01z", f: "#FFFFFF" }] },
  onion: { tint: "pink", shapes: [{ d: "M12 5c5 3 7 6 7 10a7 6 0 01-14 0c0-4 2-7 7-10z", f: "#B5476C" }, { d: "M11 1h2v5h-2z", f: "#5E9E4E" }, { d: "M12 8c2 2 3 4 3 7h-1.5c0-3-1-5-1.5-7z", f: "#D9799A" }] },
  oil: { tint: "get", shapes: [{ d: "M10 4h4v3l3 3v11H7V10l3-3z", f: "#F2B544" }, { d: "M10 1h4v3h-4z", f: "#2F8F5B" }, { d: "M9 13h6v4H9z", f: "#FFF1C9" }] },
  paneer: { tint: "t2", shapes: [{ d: "M4 8l8-4 8 4v8l-8 4-8-4z", f: "#FFF3D6" }, { d: "M4 8l8-4 8 4-8 4z", f: "#F2DFAE" }, { d: "M12 12v8l8-4V8z", f: "#EBD39A" }] },
  tomato: { tint: "owe", shapes: [{ d: "M12 6a8 7.5 0 110 15 8 7.5 0 010-15z", f: "#D9481F" }, { d: "M9 4l3 2.5L15 4l-1 4h-4z", f: "#2F8F5B" }] },
  veg: { tint: "get", shapes: [{ d: "M6 20c0-8 4-14 12-16-2 8-6 14-12 16z", f: "#2F8F5B" }, { d: "M7 19L16 7l1 1-9 12z", f: "#7CC08F" }] },
  bread: { tint: "t2", shapes: [{ d: "M4 10a8 5 0 0116 0v9a1 1 0 01-1 1H5a1 1 0 01-1-1z", f: "#D9A25E" }, { d: "M7 12h10v6H7z", f: "#F7DDB0" }] },
  basket: { tint: "get", shapes: [{ d: "M3 9h18l-2 12H5z", f: "#2F8F5B" }, { d: "M7 9l3-6h1.8l-3 6zM17 9l-3-6h-1.8l3 6z", f: "#8A5A2B" }, { d: "M8 12h1.6v6H8zM11.2 12h1.6v6h-1.6zM14.4 12H16v6h-1.6z", f: "#7CC08F" }] },
  receipt: { tint: "t1", shapes: [{ d: "M5 2h14v20l-3.5-2-3.5 2-3.5-2L5 22z", f: "#FFFFFF" }, { d: "M8 7h8v1.8H8zM8 11h8v1.8H8zM8 15h5v1.8H8z", f: "#E0582C" }] },
  pot: { tint: "t2", shapes: [{ d: "M2 10h20v2h-1v6a3 3 0 01-3 3H6a3 3 0 01-3-3v-6H2z", f: "#E0582C" }, { d: "M8 2c1.2 1.6-1.2 2.6 0 4.6l1.3-.6c-.7-1.2 1.3-2.3 0-4.6zM14 2c1.2 1.6-1.2 2.6 0 4.6l1.3-.6c-.7-1.2 1.3-2.3 0-4.6z", f: "#C2B3A6" }] },
  coins: { tint: "t2", shapes: [{ d: "M9 6a6 6 0 110 12A6 6 0 019 6z", f: "#F2B544" }, { d: "M15 5a6 6 0 110 12 6 6 0 010-12z", f: "#E89B2E" }] },
  gas: { tint: "owe", shapes: [{ d: "M8 6h8a3 3 0 013 3v10a2 2 0 01-2 2H7a2 2 0 01-2-2V9a3 3 0 013-3z", f: "#C93B2B" }, { d: "M10 2h4v4h-4z", f: "#8A7D73" }, { d: "M5 12h14v2H5z", f: "#F28B7A" }] },
  house: { tint: "t1", shapes: [{ d: "M3 11l9-8 9 8v10H3z", f: "#E0582C" }, { d: "M10 14h4v7h-4z", f: "#FFF1D6" }] },
  plate: { tint: "t2", shapes: [{ d: "M12 2a10 10 0 110 20 10 10 0 010-20z", f: "#FFFFFF" }, { d: "M12 6a6 6 0 110 12 6 6 0 010-12z", f: "#F2B544" }, { d: "M9 10h6v4H9z", f: "#2F8F5B" }] },
  chai: { tint: "neutral", shapes: [{ d: "M3 8h13v5a6 6 0 01-6 6H9a6 6 0 01-6-6z", f: "#B8692E" }, { d: "M16 9h2a2.5 2.5 0 010 5h-2v-1.6h2a.9.9 0 000-1.8h-2z", f: "#B8692E" }, { d: "M4 8h11v2H4z", f: "#E6B98A" }] },
} as const satisfies Record<string, FoodIconDef>;

export type FoodIconName = keyof typeof FOOD_ICONS;

/** The icon to draw when nothing matches: the grocery basket. */
export const FALLBACK_FOOD_ICON: FoodIconName = "basket";

// Words that pick an icon, checked in order (first match wins). Lower case;
// a word matches a whole word or the start of one ("eggs" by "egg").
const ITEM_WORDS: readonly [FoodIconName, readonly string[]][] = [
  ["paneer", ["paneer", "cheese", "tofu"]],
  ["milk", ["milk", "curd", "dahi", "yogurt", "yoghurt", "buttermilk", "cream", "lassi"]],
  ["egg", ["egg"]],
  ["oil", ["oil", "ghee", "butter"]],
  ["dal", ["dal", "daal", "lentil", "moong", "masoor", "chana", "rajma", "toor", "urad"]],
  ["rice", ["rice", "basmati", "poha", "biryani", "pulao", "kheer"]],
  ["bread", ["bread", "roti", "atta", "flour", "maida", "chapati", "paratha", "bun", "pav"]],
  ["onion", ["onion", "garlic", "shallot"]],
  ["tomato", ["tomato"]],
  ["veg", ["veg", "spinach", "palak", "potato", "aloo", "carrot", "beans", "cabbage", "capsicum", "coriander", "chilli", "fruit", "apple", "banana"]],
  ["curry", ["curry", "masala", "sabzi", "gravy"]],
  ["chai", ["tea", "chai", "coffee"]],
  ["gas", ["gas", "cylinder", "lpg"]],
];

const GROUP_WORDS: readonly [FoodIconName, readonly string[]][] = [
  ["house", ["flat", "home", "house", "hostel", "pg", "room"]],
  ["plate", ["lunch", "dinner", "breakfast", "brunch", "party", "potluck"]],
  ["chai", ["chai", "tea", "coffee", "office"]],
  ["veg", ["trek", "trip", "camp"]],
];

function words(text: string): string[] {
  return text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
}

function match(text: string, table: readonly [FoodIconName, readonly string[]][]): FoodIconName | null {
  const ws = words(text);
  for (const [icon, keys] of table) {
    if (ws.some((w) => keys.some((k) => w === k || w.startsWith(k) || (k.length > 3 && w.endsWith(k))))) return icon;
  }
  return null;
}

/** The icon for a pantry item or a dish, by its name ("Toor dal" → dal). */
export function foodIconFor(name: string): FoodIconName {
  return match(name, ITEM_WORDS) ?? FALLBACK_FOOD_ICON;
}

/** The icon for a group, by its name ("Flat 4B" → house); a pot when nothing fits. */
export function groupIconFor(name: string): FoodIconName {
  return match(name, GROUP_WORDS) ?? "pot";
}

/** The bill categories Paid a bill and Bought show, each with its icon. */
export const BILL_CATEGORIES = [
  { key: "groceries", label: "Groceries", icon: "basket" },
  { key: "milk", label: "Milk", icon: "milk" },
  { key: "gas", label: "Gas", icon: "gas" },
  { key: "eating-out", label: "Eating out", icon: "plate" },
  { key: "veg", label: "Veg", icon: "veg" },
] as const satisfies readonly { key: string; label: string; icon: FoodIconName }[];

/** The icon for what a bill was for ("Zepto groceries" → basket); a receipt when nothing fits. */
export function billIconFor(what: string): FoodIconName {
  const ws = words(what);
  if (ws.some((w) => ["grocer", "zepto", "blinkit", "bigbasket", "kirana", "instamart", "dmart"].some((k) => w.startsWith(k)))) return "basket";
  if (ws.some((w) => ["dinner", "lunch", "zomato", "swiggy", "restaurant", "takeaway", "eat"].some((k) => w.startsWith(k)))) return "plate";
  return match(what, ITEM_WORDS) ?? "receipt";
}

/** The theme token behind a tint, for the tile a food icon sits on. */
export const FOOD_TINT_VAR: Record<FoodTint, string> = {
  t1: "hsl(var(--cp-accent-tint))",
  t2: "hsl(var(--cp-soon-tint))",
  get: "hsl(var(--cp-owed-tint))",
  owe: "hsl(var(--cp-owe-tint))",
  blue: "hsl(var(--cp-slate-tint))",
  pink: "hsl(var(--cp-purple-tint))",
  neutral: "hsl(var(--cp-line))",
};
