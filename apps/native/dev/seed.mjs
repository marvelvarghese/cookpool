#!/usr/bin/env node
// Fills the local server with the design's sample kitchen, through CookPool's
// own API as each person. Local only, and only made-up people.
//
//   node apps/native/dev/seed.mjs     (after local-api.mjs; for a clean start, run that with --reset first)
//
// It takes under a minute, longer when the API's rate limits make it wait.
import { runSchedule } from "./schedule.mjs";
import { PEOPLE } from "./spliteco-stand-in.mjs";

const API = process.env.API ?? "http://127.0.0.1:8788";
const STAND_IN = process.env.STAND_IN ?? "http://127.0.0.1:8789";
for (const u of [API, STAND_IN]) if (!["127.0.0.1", "localhost"].includes(new URL(u).hostname)) throw new Error("the seed only runs against this machine");

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const people = {};

/** One call as `who`, waiting out the rate limit. Throws on any other refusal. */
async function call(who, method, path, body) {
  for (;;) {
    const headers = { accept: "application/json", authorization: `Bearer ${people[who].token}` };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (method !== "GET") headers["idempotency-key"] = crypto.randomUUID();
    const r = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 429) {
      await new Promise((done) => setTimeout(done, 1000 * Number(r.headers.get("retry-after") ?? 5)));
      continue;
    }
    const json = r.status === 204 ? {} : await r.json();
    if (!r.ok) throw new Error(`${who} ${method} ${path}: ${r.status} ${JSON.stringify(json.error)}`);
    return json.data;
  }
}
const post = (who, path, body = {}) => call(who, "POST", path, body);
const put = (who, path, body) => call(who, "PUT", path, body);
const k = (org, rest) => `/v1/organizations/${org}/kitchen/${rest}`;
const me = (rest) => `/v1/kitchen/me/${rest}`;

for (const key of Object.keys(PEOPLE)) {
  const r = await fetch(`${STAND_IN}/dev/session?person=${key}`);
  const s = await r.json();
  if (!r.ok) throw new Error(`sign-in as ${key}: ${s.error.message}`);
  people[key] = { token: s.token };
  people[key].id = (await call(key, "GET", "/v1/auth/session")).user.id;
}
if ((await call("nila", "GET", me("kitchens"))).kitchens.length) {
  console.log("already seeded; start local-api.mjs with --reset for a clean one");
  process.exit(0);
}
const id = (who) => people[who].id;
console.log("signed in", Object.keys(people).join(", "));

// ── People and kitchens ──────────────────────────────────────
const PROFILES = {
  nila: ["nilacooks", "Kerala food in a small flat. Weeknights, mostly."],
  dev: ["deviyer", null],
  meera: ["meeraskitchen", "Breakfast is the best meal."],
  asha: ["asharao", null],
  ben: ["bencooks", "Learning dosa, slowly."],
  anu: ["anu.eats", "Amma’s recipes, written down at last."],
};
for (const [who, [handle, about]] of Object.entries(PROFILES)) {
  await put(who, me("profile"), { handle, name: PEOPLE[who].name, about, privacy: who === "asha" ? "private" : "public" });
}
const start = async (who, name, others) => {
  const { kitchen } = await post(who, "/v1/kitchen/kitchens", { name });
  for (const o of others) await post(who, k(kitchen.id, "members"), { subjectId: id(o) });
  return kitchen.id;
};
const flat = await start("nila", "Flat 4B", ["dev", "meera"]);
const office = await start("asha", "Office pantry", ["nila", "ben"]);
await call("asha", "PATCH", k(office, "settings"), { wastePolicy: "buyer_absorbs" });
// SplitEco groups that are not kitchens yet, for Start a kitchen: made in the stand-in, as SplitEco would.
await standInGroups();
console.log("kitchens ready");

// ── What is in them: [kitchen, name, category, bought, unit, rupees, buyer, use-by in days, more] ──
const ITEMS = [
  [flat, "Milk", "Dairy & Eggs", 1000, "ml", 66, "meera", 1, { tag: "Breakfast" }],
  [flat, "Spinach", "Produce", 300, "g", 42, "nila", 1, { tag: "Urgent" }],
  [flat, "King fish", "Proteins", 500, "g", 540, "dev", 2, { note: "For Sunday’s moilee" }],
  [flat, "Paneer", "Dairy & Eggs", 300, "g", 142.5, "nila", 4],
  [flat, "Eggs", "Dairy & Eggs", 12, "pcs", 96, "dev", 9, { tag: "Breakfast" }],
  [flat, "Coconut milk", "Pantry", 400, "ml", 110, "nila", 60],
  [flat, "Red onions", "Produce", 1000, "g", 60, "meera", 11],
  [flat, "Tomato", "Produce", 500, "g", 45, "nila", 3],
  [flat, "Basmati rice", "Grains", 5000, "g", 640, "dev", 90],
  [flat, "Toor dal", "Grains", 1000, "g", 165, "nila", 80],
  [flat, "Coconut oil", "Pantry", 1000, "ml", 310, "dev", 70],
  [flat, "Saffron", "Pantry", 2, "g", 480, "meera", 200, { askFirst: true, note: "Ask before you use this" }],
  [flat, "Ghee", "Dairy & Eggs", 500, "ml", 340, "nila", 45, { tag: "Organic" }],
  [flat, "Garlic", "Produce", 20, "pcs", 40, "dev", 20],
  [office, "Filter coffee", "Pantry", 500, "g", 390, "asha", 40],
  [office, "Oat biscuits", "Pantry", 24, "pcs", 180, "nila", 25, { tag: "Shared" }],
  [office, "Milk", "Dairy & Eggs", 1000, "ml", 66, "ben", 0],
  [null, "Rolled oats", "Grains", 1000, "g", 190, "nila", 100, { tag: "Breakfast" }],
  [null, "Dark chocolate", "Pantry", 4, "pcs", 420, "nila", 120, { note: "Mine, all mine" }],
];
const items = {};
for (const [org, name, category, quantity, unit, rupees, buyer, useBy, more] of ITEMS) {
  const body = { name, category, quantity, unit, priceMinor: Math.round(rupees * 100), boughtOn: day(-6), expiresOn: day(useBy), ...more };
  const { item } = await post(buyer, org ? k(org, "items") : me("items"), body);
  items[(org === office ? "office " : "") + name] = item;
}
const put1 = (name, measure) => put("nila", k(flat, `items/${items[name].id}/measures`), { measures: [measure] });
await put1("Milk", { one: "glass", many: "glasses", count: 4, amountMilli: 1_000_000 });
await put1("Red onions", { one: "onion", many: "onions", count: 1, amountMilli: 150_000 });
console.log(`${ITEMS.length} pantry items`);

// ── Uses ─────────────────────────────────────────────────────
const use = (who, org, name, quantity, unit, consumers = [who]) =>
  post(who, k(org, `items/${items[(org === office ? "office " : "") + name].id}/uses`), { quantity, unit, consumers: consumers.map(id) });
await use("nila", flat, "Coconut oil", 500, "ml");
await use("meera", flat, "Coconut oil", 360, "ml", ["meera", "dev"]);
await use("nila", flat, "Red onions", 150, "g");
await use("dev", flat, "Toor dal", 200, "g");
await use("nila", flat, "Basmati rice", 1300, "g", ["nila", "dev", "meera"]);
await use("nila", flat, "Basmati rice", 500, "g");
await use("meera", flat, "Ghee", 90, "ml");
await use("dev", flat, "Garlic", 6, "pcs");
await use("dev", flat, "Paneer", 100, "g");
await use("nila", flat, "King fish", 50, "g");
await use("nila", flat, "Milk", 250, "ml");
await use("ben", office, "Oat biscuits", 6, "pcs");
await use("nila", office, "Filter coffee", 100, "g");
await use("asha", office, "Filter coffee", 220, "g", ["asha", "ben"]);
await use("ben", office, "Oat biscuits", 9, "pcs", ["ben", "asha", "nila"]);
await use("asha", office, "Milk", 600, "ml", ["asha", "ben"]);
await post("nila", me(`items/${items["Rolled oats"].id}/uses`), { quantity: 300, unit: "g" });
await post("nila", me(`items/${items["Dark chocolate"].id}/uses`), { quantity: 1, unit: "pcs" });

// ── A purchase, and the shopping lists ───────────────────────
await post("nila", me("purchases"), {
  lines: [
    { pantry: flat, name: "Curd", category: "Dairy & Eggs", quantity: 400, unit: "g", priceMinor: 4500, expiresOn: day(5) },
    { pantry: flat, name: "Bananas", category: "Produce", quantity: 6, unit: "pcs", priceMinor: 4000, expiresOn: day(4) },
  ],
});
await post("nila", k(flat, "shopping"), { name: "Ginger", qtyMilli: 100_000, unit: "g" });
await post("meera", k(flat, "shopping"), { name: "Curry leaves", qtyMilli: 1000, unit: "bunch" });
await post("asha", k(office, "shopping"), { name: "Milk", qtyMilli: 1_000_000, unit: "L" });
const { staple } = await post("nila", k(flat, "staples"), { name: "Dish soap" });
await call("nila", "PATCH", k(flat, `staples/${staple.id}`), { status: "out" });
await post("nila", k(flat, "staples"), { name: "Coconut oil" });
await post("nila", me("shopping"), { name: "Chia seeds", qtyMilli: 200_000, unit: "g" });
console.log("uses, a purchase and shopping lists");

// ── Recipes ──────────────────────────────────────────────────
const line = (name, quantity, unit, isMain = false) => (quantity === null ? { name, toTaste: true } : { name, quantity, unit, isMain });
const timed = (text, minutes, more) => ({ text, ...(minutes ? { minSeconds: minutes * 60, maxSeconds: minutes * 60 } : {}), ...more });
// A line only finds what is in the kitchen when it names a food the server knows.
const foods = {};
const food = async (name) => (foods[name] ??= ((await call("nila", "GET", `/v1/kitchen/foods?q=${encodeURIComponent(name)}`)).foods.find((f) => [f.name, f.matchedName].some((n) => n.toLowerCase() === name.toLowerCase())) ?? { key: null }).key);
const recipe = async (who, body, listed) => {
  for (const l of body.lines ?? []) l.foodKey = await food(l.name);
  const r = (await post(who, me("recipes"), body)).recipe;
  return listed ? (await call(who, "PATCH", me(`recipes/${r.id}`), { listed: true })).recipe : r;
};
const eggCurry = await recipe("nila", {
  name: "Nadan Egg Curry", servesHalf: 8, minutes: 30, kind: "dal_curry", visibility: "groups", tools: ["Kadai"],
  lines: [line("Eggs", 6, "pcs", true), line("Red onions", 200, "g"), line("Tomato", 120, "g"), line("Coconut milk", 200, "ml"), line("Coconut oil", 2, "tbsp"), line("Garlic", 4, "pcs"), line("Salt", null)],
  steps: [
    timed("Boil the eggs, peel them and make light slits.", 10, { phase: "prep", lines: [0], heat: 2, handsOff: true }),
    timed("Fry the onions in coconut oil until golden.", 8, { lines: [1, 4], heat: 2, sense: "look", checkpoint: "Golden at the edges" }),
    timed("Add garlic and tomato; cook until the oil separates.", 6, { lines: [2, 5], heat: 2, tip: "A pinch of salt helps the tomato break down" }),
    timed("Pour in the coconut milk, slip in the eggs and warm through.", 5, { lines: [0, 3, 6], heat: 1 }),
  ],
});
const palak = await recipe("nila", {
  name: "Palak Paneer", servesHalf: 6, minutes: 25, kind: "dal_curry", visibility: "only_me",
  lines: [line("Spinach", 300, "g", true), line("Paneer", 200, "g"), line("Red onions", 100, "g"), line("Ghee", 1, "tbsp"), line("Salt", null)],
  steps: [timed("Blanch the spinach, then blend it.", 6), timed("Fry the onions in ghee.", 6), timed("Add the spinach and paneer; simmer.", 8)],
});
const dalTadka = await recipe("dev", {
  name: "Dal Tadka", servesHalf: 8, minutes: 35, kind: "dal_curry", visibility: "groups",
  lines: [line("Toor dal", 200, "g", true), line("Red onions", 100, "g"), line("Tomato", 100, "g"), line("Ghee", 1, "tbsp"), line("Garlic", 4, "pcs"), line("Salt", null)],
  steps: [{ text: "Pressure cook the dal with turmeric.", whistles: 3, heat: 3, handsOff: true, lines: [0] }, timed("Fry the onion, garlic and tomato in ghee.", 8), timed("Mix and simmer.", 5)],
});
const moilee = await recipe("anu", {
  name: "Kerala Fish Moilee", servesHalf: 8, minutes: 25, kind: "dal_curry", visibility: "link",
  lines: [line("King fish", 500, "g", true), line("Coconut milk", 400, "ml"), line("Red onions", 150, "g"), line("Tomato", 120, "g"), line("Coconut oil", 2, "tbsp"), line("Salt", null)],
  steps: [timed("Soften the onions in coconut oil.", 6), timed("Add thin coconut milk and the fish; poach gently.", 10), timed("Turn the heat off, then pour in the thick coconut milk.", 2)],
}, true);
const puttu = await recipe("meera", {
  name: "Puttu & Kadala Curry", servesHalf: 6, minutes: 40, kind: "breakfast", visibility: "link",
  lines: [line("Kadala", 250, "g", true), line("Puttu flour", 300, "g"), line("Grated coconut", 100, "g"), line("Salt", null)],
  steps: [timed("Pressure cook the soaked kadala.", 20), timed("Layer flour and coconut; steam.", 8), timed("Finish the curry with roasted coconut.", 10)],
}, true);
const dosa = await recipe("ben", {
  name: "Crispy Dosa", servesHalf: 4, minutes: 15, kind: "breakfast", visibility: "link",
  lines: [line("Dosa batter", 500, "ml", true), line("Ghee", 2, "tbsp"), line("Salt", null)],
  steps: [timed("Heat the tawa until a drop of water dances.", 2), timed("Swirl the batter thin; cook until golden.", 4)],
}, true);
await post("nila", me("recipes/copies"), { recipeId: moilee.id });
await post("nila", me(`recipes/${eggCurry.id}/link`));
console.log("recipes");

// ── Dishes: one waiting for claims, one finalized, one sent, one draft ──
const cook = async (who, r, org, servings, uses, more = {}) =>
  (await post(who, me("dishes"), {
    name: r.name, orgId: org, portionsHalf: servings * 2, splitMode: "claims", recipeId: r.id, recipeFactorMilli: 1000,
    ingredients: uses.map(([name, quantity, unit], i) => ({ itemId: items[name].id, quantity, unit, recipeLine: i })), ...more,
  })).dish;
const claim = (who, dish, half) => put(who, k(flat, `dishes/${dish.id}/claims/me`), { portionsHalf: half });
const dal = await cook("dev", dalTadka, flat, 4, [["Toor dal", 200, "g"], ["Red onions", 100, "g"], ["Tomato", 100, "g"], ["Ghee", 15, "ml"]], { extrasMinor: 4000 });
await claim("nila", dal, 2);
await claim("dev", dal, 4);
await claim("meera", dal, 2);
await post("dev", k(flat, `dishes/${dal.id}/finalize`));
await cook("nila", palak, flat, 3, [["Spinach", 50, "g"], ["Paneer", 50, "g"]], { splitMode: "assign" });
const egg = await cook("nila", eggCurry, flat, 4, [["Eggs", 5, "pcs"], ["Red onions", 150, "g"], ["Tomato", 120, "g"]], { extrasMinor: 3000 });
await claim("nila", egg, 2);
await claim("dev", egg, 2);
// Meera's, waiting for Nila and Dev to say what they ate; and a dish of Nila's own, just for her.
const fritters = (await post("meera", me("dishes"), { name: "Banana Fritters", orgId: flat, portionsHalf: 6, splitMode: "claims", extrasMinor: 6000, newItems: [{ name: "Jaggery", category: "Pantry", quantity: 100, unit: "g", priceMinor: 3000 }] })).dish;
await claim("meera", fritters, 2);
await post("nila", me("dishes"), { name: "Tomato Rice", orgId: null, portionsHalf: 4, splitMode: "assign", ingredients: [{ itemId: items["Basmati rice"].id, quantity: 200, unit: "g" }] });
// The bills' 10 minutes to undo pass, and they go to SplitEco: balances have figures.
await runSchedule(API, 11);
await runSchedule(API, 12);
console.log("dishes");

// ── Asks ─────────────────────────────────────────────────────
await post("nila", k(flat, `items/${items.Saffron.id}/asks`), { quantity: 0.2, unit: "g" });
const { item: tea } = await post("nila", k(flat, "items"), { name: "Darjeeling tea", category: "Pantry", quantity: 100, unit: "g", priceMinor: 52000, expiresOn: day(180), askFirst: true });
await post("dev", k(flat, `items/${tea.id}/asks`), { quantity: 10, unit: "g" });
console.log("asks");

// ── Community ────────────────────────────────────────────────
const follow = (who, whom) => post(who, me(`follows/${PROFILES[whom][0]}`));
for (const [who, whom] of [["nila", "anu"], ["nila", "meera"], ["nila", "asha"], ["dev", "nila"], ["meera", "nila"], ["anu", "nila"], ["ben", "anu"], ["asha", "meera"]]) await follow(who, whom);
const share = async (who, r, servings, caption, extrasMinor) => {
  const dish = await cook(who, r, null, servings, [], { extrasMinor, splitMode: "assign" });
  return (await post(who, me("posts"), { dishId: dish.id, caption, audience: "public" })).post;
};
const p3 = await share("ben", dosa, 2, "Third try. Finally thin enough.", 6000);
const p2 = await share("meera", puttu, 3, "Sunday breakfast, done properly.", 9000);
const p1 = await share("anu", moilee, 4, "Amma’s trick: turn the heat off before the thick coconut milk goes in.", 61000);
const mine = (await post("nila", me("posts"), { dishId: egg.id, caption: "Tuesday’s egg curry.", audience: "followers" })).post;
const say = (who, p, body) => post(who, `/v1/kitchen/posts/${p.id}/comments`, { body });
await say("meera", p1, "Trying this on Sunday");
await say("ben", p1, "Does frozen fish work?");
await say("asha", p2, "That steam!");
await say("dev", mine, "Save me some.");
for (const [who, p] of [["nila", p1], ["meera", p1], ["dev", p1], ["nila", p2], ["anu", p2], ["anu", p3], ["meera", mine], ["dev", mine]]) await post(who, `/v1/kitchen/posts/${p.id}/yum`);
console.log("posts, comments and yums\ndone");

async function standInGroups() {
  for (const [name, others] of [["Goa trip", ["dev", "meera", "ben"]], ["Sunday football", ["dev", "ben"]]]) {
    const r = await fetch(`${STAND_IN}/dev/groups`, { method: "POST", body: JSON.stringify({ person: "nila", name, others }) });
    if (!r.ok) throw new Error(`stand-in group ${name}: ${r.status}`);
  }
}
