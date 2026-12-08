import type { KitchenRecipe, KitchenRecipeLine, KitchenRecipeStep, ReachableItem, RecipeSummary } from "@saas/contracts/kitchen";
import type { KitchenMatch } from "./cook";
import { PERSONAL_KITCHEN } from "./cook";

/**
 * Built-in Kerala & Indian recipe catalogue with dish photos (cookpool-clay-kitchen CK-7).
 * Every recipe uses a deterministic `rcp_cat…` ID so `parseRecipeRef` accepts it cleanly
 * on `/recipes/<id>/cook` without hitting the backend when browsing or cooking from the catalogue.
 */

export interface CatalogueRecipeSpec {
  id: string;
  name: string;
  subtitle: string;
  region: string;
  minutes: number;
  serves: number;
  kcal: number;
  proteinG: number;
  photoUrl: string;
  ingredients: readonly {
    name: string;
    quantity: number | null;
    unit: string | null;
    dimension: "mass" | "volume" | "count" | null;
    toTaste?: boolean;
    isMain?: boolean;
  }[];
  steps: readonly {
    text: string;
    minutes?: number;
  }[];
}

const CREATED_AT = "2026-01-01T00:00:00.000Z";

function qtyToMilli(quantity: number | null, unit: string | null): number | null {
  if (quantity === null || unit === null) return null;
  const u = unit.toLowerCase();
  if (u === "kg" || u === "l") return Math.round(quantity * 1_000_000);
  if (u === "tbsp") return Math.round(quantity * 15_000);
  if (u === "tsp") return Math.round(quantity * 5_000);
  if (u === "cup") return Math.round(quantity * 240_000);
  return Math.round(quantity * 1000);
}

function toKitchenRecipe(spec: CatalogueRecipeSpec): KitchenRecipe {
  const lines: KitchenRecipeLine[] = spec.ingredients.map((ing, idx) => ({
    position: idx,
    foodKey: null,
    name: ing.name,
    qtyMilli: ing.toTaste ? null : qtyToMilli(ing.quantity, ing.unit),
    quantity: ing.toTaste ? null : ing.quantity,
    unit: ing.toTaste ? null : ing.unit,
    dimension: ing.toTaste ? null : ing.dimension,
    toTaste: Boolean(ing.toTaste),
    isMain: Boolean(ing.isMain),
  }));
  const mainLine = lines.find((l) => l.isMain) ?? lines.find((l) => l.quantity !== null) ?? null;
  const guidedSteps: KitchenRecipeStep[] = spec.steps.map((s, idx) => ({
    position: idx,
    key: `${spec.id}_step_${idx + 1}`,
    text: s.text,
    phase: "cook",
    lines: [],
    heat: null,
    minSeconds: s.minutes ? s.minutes * 60 : null,
    maxSeconds: s.minutes ? s.minutes * 60 : null,
    whistles: null,
    handsOff: false,
    timeRule: "fixed",
    sense: null,
    checkpoint: null,
    tip: null,
  }));
  return {
    id: spec.id,
    ownerId: "usr_cookpool",
    ownerName: "Cookpool",
    name: spec.name,
    servesHalf: spec.serves * 2,
    serves: spec.serves,
    minutes: spec.minutes,
    kind: null,
    visibility: "groups",
    isSystem: true,
    mine: false,
    source: null,
    savedBy: 0,
    lineCount: lines.length,
    main: mainLine
      ? {
          position: mainLine.position,
          foodKey: mainLine.foodKey,
          name: mainLine.name,
          qtyMilli: mainLine.qtyMilli,
          quantity: mainLine.quantity,
          unit: mainLine.unit,
        }
      : null,
    lastCookedAt: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    lines,
    steps: spec.steps.map((s) => s.text),
    linkCode: null,
    guidedSteps,
    tools: [],
    longPrep: [],
  };
}

export const CATALOGUE_SPECS: readonly CatalogueRecipeSpec[] = [
  {
    id: "rcp_catKozhikodenBiriyani",
    name: "Kozhikoden Biriyani",
    subtitle: "Fragrant Kaima rice dum biriyani with crispy shallots, cashews & Malabar masala",
    region: "Malabar Classic",
    minutes: 55,
    serves: 4,
    kcal: 640,
    proteinG: 34,
    photoUrl: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Chicken", quantity: 750, unit: "g", dimension: "mass", isMain: true },
      { name: "Kaima / Jeerakasala Rice", quantity: 500, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 300, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 200, unit: "g", dimension: "mass" },
      { name: "Curd", quantity: 120, unit: "g", dimension: "mass" },
      { name: "Ghee", quantity: 60, unit: "ml", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Garam Masala", quantity: 2, unit: "tsp", dimension: "volume" },
      { name: "Cashews & Raisins", quantity: 40, unit: "g", dimension: "mass" },
      { name: "Coriander & Mint Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Marinate chicken with curd, turmeric, chilly powder, lemon juice, and salt for 20 minutes.", minutes: 20 },
      { text: "Fry thinly sliced onions, cashews, and raisins in ghee until golden brown; reserve half for garnish.", minutes: 8 },
      { text: "Saute ginger-garlic paste, green chillies, and tomatoes, then add marinated chicken and cook until tender with thick masala.", minutes: 15 },
      { text: "Cook rinsed Kaima rice with whole spices (cardamom, cloves, cinnamon) and ghee until 90% done.", minutes: 10 },
      { text: "Layer rice over chicken masala with fried onions, mint, coriander, and ghee; seal and dum cook on low flame.", minutes: 12 },
    ],
  },
  {
    id: "rcp_catChickenCurry",
    name: "Kerala Chicken Curry",
    subtitle: "Nadan Kozhi Curry simmered with roasted spices, shallots & curry leaves",
    region: "Kerala Nadan",
    minutes: 35,
    serves: 4,
    kcal: 420,
    proteinG: 36,
    photoUrl: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Chicken", quantity: 750, unit: "g", dimension: "mass", isMain: true },
      { name: "Onion", quantity: 250, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Coconut Milk", quantity: 200, unit: "ml", dimension: "volume" },
      { name: "Coconut Oil", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Coriander Powder", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Chilly Powder", quantity: 1.5, unit: "tbsp", dimension: "volume" },
      { name: "Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Heat coconut oil, crackle mustard seeds and curry leaves, then saute sliced onions until golden.", minutes: 8 },
      { text: "Stir in ginger-garlic paste, green chillies, and tomatoes until soft and oil separates.", minutes: 5 },
      { text: "Lower heat and roast chilly, coriander, turmeric, and pepper powders for 2 minutes.", minutes: 2 },
      { text: "Add chicken pieces, coat well in masala, add warm water, cover and simmer until cooked.", minutes: 16 },
      { text: "Pour in thick coconut milk, swirl gently, and finish with fresh curry leaves and coconut oil.", minutes: 4 },
    ],
  },
  {
    id: "rcp_catChillyChicken",
    name: "Chilly Chicken",
    subtitle: "Crispy fried chicken tossed in glossy soy-chilly garlic glaze with bell peppers",
    region: "Indo-Chinese",
    minutes: 30,
    serves: 3,
    kcal: 460,
    proteinG: 32,
    photoUrl: "https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Boneless Chicken", quantity: 500, unit: "g", dimension: "mass", isMain: true },
      { name: "Capsicum", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Cornflour", quantity: 4, unit: "tbsp", dimension: "volume" },
      { name: "Soy Sauce", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Chilly Sauce", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Garlic", quantity: 6, unit: "pcs", dimension: "count" },
      { name: "Egg", quantity: 1, unit: "pcs", dimension: "count" },
      { name: "Spring Onion", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Coat boneless chicken cubes with egg, cornflour, soy sauce, pepper, and salt; rest 10 minutes.", minutes: 10 },
      { text: "Shallow or deep fry chicken pieces until crisp and golden brown; drain on paper.", minutes: 8 },
      { text: "Stir-fry chopped garlic, ginger, green chillies, cubed onions, and capsicum on high flame.", minutes: 4 },
      { text: "Add soy sauce, chilly sauce, tomato ketchup, and a splash of cornflour slurry; toss chicken to glaze.", minutes: 4 },
    ],
  },
  {
    id: "rcp_catButterChicken",
    name: "Butter Chicken",
    subtitle: "Tandoori-spiced chicken simmered in velvety tomato-butter makhani gravy",
    region: "North Indian",
    minutes: 40,
    serves: 4,
    kcal: 540,
    proteinG: 35,
    photoUrl: "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Boneless Chicken", quantity: 600, unit: "g", dimension: "mass", isMain: true },
      { name: "Tomato", quantity: 400, unit: "g", dimension: "mass" },
      { name: "Butter", quantity: 60, unit: "g", dimension: "mass" },
      { name: "Fresh Cream", quantity: 100, unit: "ml", dimension: "volume" },
      { name: "Curd", quantity: 80, unit: "g", dimension: "mass" },
      { name: "Cashews", quantity: 30, unit: "g", dimension: "mass" },
      { name: "Ginger Garlic Paste", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Kashmiri Chilly Powder", quantity: 2, unit: "tsp", dimension: "volume" },
      { name: "Kasuri Methi", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Marinate chicken in curd, Kashmiri chilly, ginger-garlic paste, and garam masala; pan-sear until charred.", minutes: 12 },
      { text: "Simmer tomatoes, cashews, butter, and ginger-garlic until mushy, then blend into a silky puree.", minutes: 12 },
      { text: "Strain puree back into the pan with remaining butter, Kashmiri chilly, and a pinch of sugar.", minutes: 6 },
      { text: "Fold in seared chicken, fresh cream, and crushed kasuri methi; simmer 5 minutes.", minutes: 5 },
    ],
  },
  {
    id: "rcp_catDosa",
    name: "Crispy Dosa",
    subtitle: "Golden fermented rice-urad crepe served hot with coconut chutney & sambar",
    region: "South Indian",
    minutes: 15,
    serves: 3,
    kcal: 290,
    proteinG: 8,
    photoUrl: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Dosa Batter", quantity: 500, unit: "ml", dimension: "volume", isMain: true },
      { name: "Ghee", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Potato", quantity: 250, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
      { name: "Salt", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Heat a cast-iron tawa until medium-hot, sprinkle water and wipe clean.", minutes: 2 },
      { text: "Pour a ladle of fermented dosa batter in the center and swirl outward into a thin circle.", minutes: 2 },
      { text: "Drizzle ghee along the edges and cook until golden crisp underneath; fold with masala if desired.", minutes: 4 },
    ],
  },
  {
    id: "rcp_catGheeRice",
    name: "Malabar Ghee Rice",
    subtitle: "Aromatic Neychoru studded with fried shallots, cashews, raisins & whole spices",
    region: "Malabar Classic",
    minutes: 25,
    serves: 4,
    kcal: 450,
    proteinG: 9,
    photoUrl: "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Kaima / Basmati Rice", quantity: 400, unit: "g", dimension: "mass", isMain: true },
      { name: "Ghee", quantity: 50, unit: "ml", dimension: "volume" },
      { name: "Onion", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Cashews", quantity: 30, unit: "g", dimension: "mass" },
      { name: "Raisins", quantity: 20, unit: "g", dimension: "mass" },
      { name: "Whole Spices (Cardamom, Cloves, Cinnamon)", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Wash and drain Kaima rice; fry sliced onions, cashews, and raisins in ghee and set aside.", minutes: 6 },
      { text: "In the same ghee, temper cardamom, cloves, cinnamon, and bay leaf; roast drained rice for 2 minutes.", minutes: 3 },
      { text: "Add boiling water (1.75x rice) and salt, cover tightly, and cook on low heat until fluffy.", minutes: 14 },
      { text: "Fluff with a fork and top generously with fried shallots, cashews, and raisins.", minutes: 2 },
    ],
  },
  {
    id: "rcp_catBeefCurry",
    name: "Kerala Beef Curry",
    subtitle: "Slow-simmered Nadan beef curry with shallots, roasted coconut & aromatic spices",
    region: "Kerala Nadan",
    minutes: 50,
    serves: 4,
    kcal: 510,
    proteinG: 42,
    photoUrl: "https://images.unsplash.com/photo-1545247181-516773cae754?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Beef", quantity: 750, unit: "g", dimension: "mass", isMain: true },
      { name: "Shallots / Onion", quantity: 250, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 120, unit: "g", dimension: "mass" },
      { name: "Coconut Tidbits", quantity: 50, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 2.5, unit: "tbsp", dimension: "volume" },
      { name: "Coriander Powder", quantity: 2.5, unit: "tbsp", dimension: "volume" },
      { name: "Black Pepper Powder", quantity: 1.5, unit: "tsp", dimension: "volume" },
      { name: "Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Pressure cook beef with turmeric, chilly powder, coriander powder, ginger-garlic, and salt until tender.", minutes: 25 },
      { text: "Fry coconut tidbits in coconut oil until golden, then saute shallots, green chillies, and curry leaves.", minutes: 10 },
      { text: "Add tomatoes and garam masala, cook down, then tip in the cooked beef and its stock.", minutes: 10 },
      { text: "Simmer uncovered until rich and glossy; finish with freshly cracked black pepper and curry leaves.", minutes: 5 },
    ],
  },
  {
    id: "rcp_catBeefRoast",
    name: "Kerala Beef Roast",
    subtitle: "Dark peppery Beef Ularthiyathu slow-roasted in coconut oil with curry leaves",
    region: "Kerala Classic",
    minutes: 55,
    serves: 4,
    kcal: 530,
    proteinG: 44,
    photoUrl: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Beef", quantity: 750, unit: "g", dimension: "mass", isMain: true },
      { name: "Shallots", quantity: 300, unit: "g", dimension: "mass" },
      { name: "Coconut Tidbits", quantity: 60, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 4, unit: "tbsp", dimension: "volume" },
      { name: "Black Pepper Powder", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Fennel Powder", quantity: 1.5, unit: "tsp", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Pressure cook cubed beef with turmeric, chilly powder, coriander powder, fennel, and salt.", minutes: 25 },
      { text: "Roast coconut tidbits and crushed shallots in coconut oil in a heavy iron kadai until deeply caramelized.", minutes: 12 },
      { text: "Add cooked beef and slow-roast on medium-low flame, tossing often until dark brown and dry-coated.", minutes: 15 },
      { text: "Toss with freshly ground black pepper, plenty of curry leaves, and a final drizzle of coconut oil.", minutes: 3 },
    ],
  },
  {
    id: "rcp_catAppamStew",
    name: "Appam & Veg Stew",
    subtitle: "Lacy hoppers paired with creamy cardamom-scented coconut milk stew",
    region: "Kerala Breakfast",
    minutes: 30,
    serves: 4,
    kcal: 340,
    proteinG: 7,
    photoUrl: "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Appam Batter", quantity: 500, unit: "ml", dimension: "volume", isMain: true },
      { name: "Coconut Milk", quantity: 350, unit: "ml", dimension: "volume" },
      { name: "Potato", quantity: 200, unit: "g", dimension: "mass" },
      { name: "Carrot", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Green Peas", quantity: 80, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Whole Spices & Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Saute whole spices, sliced onions, ginger, and green chillies in coconut oil without browning.", minutes: 5 },
      { text: "Add diced potato, carrot, peas, and thin coconut milk; simmer until vegetables are tender.", minutes: 15 },
      { text: "Pour in thick coconut milk, heat gently without boiling, and garnish with curry leaves.", minutes: 4 },
      { text: "Swirl appam batter in a hot appachatti and steam covered until lacy edges crisp up.", minutes: 6 },
    ],
  },
  {
    id: "rcp_catParottaEggRoast",
    name: "Parotta & Egg Roast",
    subtitle: "Flaky Malabar parotta served with spiced caramelized onion-tomato egg roast",
    region: "Kerala Thattukada",
    minutes: 25,
    serves: 3,
    kcal: 490,
    proteinG: 18,
    photoUrl: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Eggs", quantity: 6, unit: "pcs", dimension: "count", isMain: true },
      { name: "Malabar Parotta", quantity: 6, unit: "pcs", dimension: "count" },
      { name: "Onion", quantity: 300, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 1.5, unit: "tbsp", dimension: "volume" },
      { name: "Chilly & Garam Masala", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Hard-boil eggs, peel, and make light slits along the whites.", minutes: 10 },
      { text: "Slowly caramelize thinly sliced onions in coconut oil with salt and curry leaves.", minutes: 10 },
      { text: "Add ginger-garlic, tomatoes, chilly powder, coriander, and garam masala; cook to a thick roast.", minutes: 5 },
      { text: "Gently coat boiled eggs in the roast and serve hot with flaky parottas.", minutes: 3 },
    ],
  },
  {
    id: "rcp_catFishMoilee",
    name: "Kerala Fish Moilee",
    subtitle: "Seer fish gently poached in golden turmeric coconut milk with ginger & tomato",
    region: "Syrian Christian",
    minutes: 25,
    serves: 4,
    kcal: 380,
    proteinG: 30,
    photoUrl: "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Seer / King Fish", quantity: 500, unit: "g", dimension: "mass", isMain: true },
      { name: "Coconut Milk", quantity: 400, unit: "ml", dimension: "volume" },
      { name: "Onion", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 120, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 2.5, unit: "tbsp", dimension: "volume" },
      { name: "Ginger", quantity: 20, unit: "g", dimension: "mass" },
      { name: "Turmeric & Pepper", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Rub fish steaks with turmeric, pepper, lemon juice, and salt; lightly pan-sear 2 minutes per side.", minutes: 6 },
      { text: "Saute sliced onions, julienned ginger, garlic, green chillies, and curry leaves in coconut oil.", minutes: 6 },
      { text: "Add thin coconut milk and bring to a gentle simmer; slide in fish steaks and tomato rounds.", minutes: 8 },
      { text: "Pour in thick coconut milk, swirl pan gently without stirring, and remove from heat.", minutes: 4 },
    ],
  },
  {
    id: "rcp_catKarimeenPollichathu",
    name: "Karimeen Pollichathu",
    subtitle: "Pearl spot marinated in tangy Malabar masala and pan-roasted in banana leaf",
    region: "Backwater Special",
    minutes: 35,
    serves: 2,
    kcal: 410,
    proteinG: 34,
    photoUrl: "https://images.unsplash.com/photo-1580476262798-bddd9f4b7369?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Karimeen / Pearl Spot Fish", quantity: 2, unit: "pcs", dimension: "count", isMain: true },
      { name: "Shallots", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Kokum / Tamarind", quantity: 1, unit: "tbsp", dimension: "volume" },
      { name: "Kashmiri Chilly Paste", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Banana Leaf & Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Score fish, rub with chilly-turmeric-pepper-lemon marinade, and shallow fry 4 minutes per side.", minutes: 10 },
      { text: "Saute shallots, ginger, garlic, curry leaves, and tomatoes into a thick tangy masala.", minutes: 10 },
      { text: "Wrap each fish with masala inside a wilted banana leaf parcel and roast on a tawa.", minutes: 12 },
    ],
  },
  {
    id: "rcp_catPuttuKadala",
    name: "Puttu & Kadala Curry",
    subtitle: "Steamed rice-coconut cylinders with roasted-coconut black chickpea curry",
    region: "Kerala Breakfast",
    minutes: 40,
    serves: 4,
    kcal: 410,
    proteinG: 15,
    photoUrl: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Black Chickpeas (Kadala)", quantity: 250, unit: "g", dimension: "mass", isMain: true },
      { name: "Puttu Podi (Rice Flour)", quantity: 300, unit: "g", dimension: "mass" },
      { name: "Grated Coconut", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 150, unit: "g", dimension: "mass" },
      { name: "Coconut Oil", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Coriander & Chilly Powder", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Mustard & Curry Leaves", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Pressure cook soaked black chickpeas with salt and turmeric until soft.", minutes: 20 },
      { text: "Roast grated coconut with spices until golden, grind smooth, and simmer with cooked kadala.", minutes: 12 },
      { text: "Layer moistened puttu flour and grated coconut in a puttu kutti and steam for 6 minutes.", minutes: 6 },
    ],
  },
  {
    id: "rcp_catChicken65",
    name: "Chicken 65",
    subtitle: "Fiery South Indian crispy fried chicken tempered with curry leaves & garlic",
    region: "South Indian",
    minutes: 25,
    serves: 3,
    kcal: 440,
    proteinG: 33,
    photoUrl: "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Boneless Chicken", quantity: 500, unit: "g", dimension: "mass", isMain: true },
      { name: "Curd", quantity: 60, unit: "g", dimension: "mass" },
      { name: "Rice Flour", quantity: 3, unit: "tbsp", dimension: "volume" },
      { name: "Cornflour", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Kashmiri Chilly Powder", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Ginger Garlic Paste", quantity: 1.5, unit: "tbsp", dimension: "volume" },
      { name: "Curry Leaves & Green Chillies", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Marinate chicken cubes with curd, Kashmiri chilly, ginger-garlic, rice flour, cornflour, and lemon.", minutes: 12 },
      { text: "Fry in hot oil until crisp and deep red; fry curry leaves and slit green chillies to toss on top.", minutes: 10 },
    ],
  },
  {
    id: "rcp_catPaneerButterMasala",
    name: "Paneer Butter Masala",
    subtitle: "Soft paneer cubes folded into rich, lightly sweet tomato-cashew butter gravy",
    region: "North Indian",
    minutes: 30,
    serves: 4,
    kcal: 470,
    proteinG: 19,
    photoUrl: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Paneer", quantity: 300, unit: "g", dimension: "mass", isMain: true },
      { name: "Tomato", quantity: 350, unit: "g", dimension: "mass" },
      { name: "Butter", quantity: 45, unit: "g", dimension: "mass" },
      { name: "Cashews", quantity: 30, unit: "g", dimension: "mass" },
      { name: "Fresh Cream", quantity: 60, unit: "ml", dimension: "volume" },
      { name: "Onion", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Kasuri Methi & Garam Masala", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Simmer chopped onions, tomatoes, ginger-garlic, and cashews in butter, then blend smooth.", minutes: 12 },
      { text: "Cook puree with Kashmiri chilly powder and garam masala until butter surfaces.", minutes: 8 },
      { text: "Add paneer cubes, cream, and crushed kasuri methi; simmer 5 minutes.", minutes: 5 },
    ],
  },
  {
    id: "rcp_catPalakPaneer",
    name: "Palak Paneer",
    subtitle: "Vibrant blanched spinach gravy studded with golden seared paneer cubes",
    region: "North Indian",
    minutes: 25,
    serves: 3,
    kcal: 360,
    proteinG: 20,
    photoUrl: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Spinach (Palak)", quantity: 300, unit: "g", dimension: "mass", isMain: true },
      { name: "Paneer", quantity: 250, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Garlic", quantity: 5, unit: "pcs", dimension: "count" },
      { name: "Ghee", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Cumin & Garam Masala", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Blanch spinach 2 minutes, shock in cold water, and blend with green chillies into a smooth puree.", minutes: 6 },
      { text: "Saute cumin, garlic, onions, and tomatoes in ghee until soft.", minutes: 8 },
      { text: "Pour in spinach puree, simmer 5 minutes, and fold in pan-seared paneer cubes.", minutes: 6 },
    ],
  },
  {
    id: "rcp_catDalTadka",
    name: "Dal Tadka",
    subtitle: "Creamy yellow toor dal finished with sizzling garlic-cumin ghee tadka",
    region: "Everyday Comfort",
    minutes: 20,
    serves: 4,
    kcal: 280,
    proteinG: 14,
    photoUrl: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Toor Dal", quantity: 200, unit: "g", dimension: "mass", isMain: true },
      { name: "Tomato", quantity: 100, unit: "g", dimension: "mass" },
      { name: "Onion", quantity: 80, unit: "g", dimension: "mass" },
      { name: "Ghee", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Garlic", quantity: 5, unit: "pcs", dimension: "count" },
      { name: "Cumin, Turmeric & Dried Red Chillies", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Pressure cook rinsed toor dal with turmeric, chopped tomato, and salt until creamy.", minutes: 12 },
      { text: "Temper cumin, sliced garlic, dried red chillies, and hing in hot ghee; pour sizzling over dal.", minutes: 5 },
    ],
  },
  {
    id: "rcp_catEggCurry",
    name: "Nadan Egg Curry",
    subtitle: "Boiled eggs simmered in spiced Kerala onion-tomato-coconut milk gravy",
    region: "Kerala Everyday",
    minutes: 18,
    serves: 3,
    kcal: 330,
    proteinG: 16,
    photoUrl: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80",
    ingredients: [
      { name: "Eggs", quantity: 5, unit: "pcs", dimension: "count", isMain: true },
      { name: "Onion", quantity: 200, unit: "g", dimension: "mass" },
      { name: "Tomato", quantity: 120, unit: "g", dimension: "mass" },
      { name: "Coconut Milk", quantity: 150, unit: "ml", dimension: "volume" },
      { name: "Coconut Oil", quantity: 2, unit: "tbsp", dimension: "volume" },
      { name: "Curry Leaves & Spices", quantity: null, unit: null, dimension: null, toTaste: true },
    ],
    steps: [
      { text: "Hard-boil eggs, peel, and slit lightly.", minutes: 9 },
      { text: "Saute onions, ginger-garlic, curry leaves, and tomatoes in coconut oil with chilly & coriander powder.", minutes: 6 },
      { text: "Add coconut milk and boiled eggs; simmer 3 minutes until rich.", minutes: 3 },
    ],
  },
];

export const CATALOGUE_RECIPES: readonly KitchenRecipe[] = CATALOGUE_SPECS.map(toKitchenRecipe);
export const CATALOGUE_SUMMARIES: readonly RecipeSummary[] = CATALOGUE_RECIPES;

const SPEC_BY_ID = new Map(CATALOGUE_SPECS.map((s) => [s.id, s]));
const RECIPE_BY_ID = new Map(CATALOGUE_RECIPES.map((r) => [r.id, r]));

export function isCatalogueRecipeId(id: string | null | undefined): boolean {
  return !!id && RECIPE_BY_ID.has(id);
}

export function findCatalogueRecipe(id: string | null | undefined): KitchenRecipe | null {
  return id ? (RECIPE_BY_ID.get(id) ?? null) : null;
}

export function findCatalogueSpec(id: string | null | undefined): CatalogueRecipeSpec | null {
  return id ? (SPEC_BY_ID.get(id) ?? null) : null;
}

/** Resolve a dish photo URL by recipe ID or fuzzy name match (so saved/user recipes get photos too). */
export function photoForRecipe(id: string, name?: string): string | null {
  const exact = SPEC_BY_ID.get(id);
  if (exact) return exact.photoUrl;
  const q = (name ?? "").trim().toLowerCase();
  if (!q) return null;
  for (const spec of CATALOGUE_SPECS) {
    const sn = spec.name.toLowerCase();
    if (sn === q || q.includes(sn) || sn.includes(q)) return spec.photoUrl;
  }
  return null;
}

/**
 * Client-side pantry match for a built-in catalogue recipe against the active kitchen's items.
 * To-taste lines count as always available; other lines match if any in-stock item's name
 * overlaps the ingredient name.
 */
export function matchCatalogueRecipe(
  recipe: Pick<KitchenRecipe, "lines">,
  items: readonly Pick<ReachableItem, "name" | "pantry" | "qtyLeftMilli" | "canUse">[],
  kitchen: string | null,
): KitchenMatch {
  const activeNames = items
    .filter((i) => {
      if (!i.canUse || i.qtyLeftMilli <= 0) return false;
      if (!kitchen) return true;
      return kitchen === PERSONAL_KITCHEN
        ? i.pantry.kind === "personal"
        : i.pantry.kind === "group" && i.pantry.orgId === kitchen;
    })
    .map((i) => i.name.trim().toLowerCase())
    .filter(Boolean);

  const lines = recipe.lines.length;
  let have = 0;
  for (const line of recipe.lines) {
    if (line.toTaste) {
      have += 1;
      continue;
    }
    const tokens = line.name
      .toLowerCase()
      .split(/[/,&()]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);
    const matched = activeNames.some((itemName) =>
      tokens.some((tok) => itemName.includes(tok) || tok.includes(itemName)),
    );
    if (matched) have += 1;
  }
  return {
    lines,
    have,
    missingCount: lines - have,
    matchPct: Math.round((have / Math.max(1, lines)) * 100),
  };
}
