#!/usr/bin/env node
// Writes assets/foods.json: the 28 things the website offers to add, from its own
// list (ks-pantry/catalogue.ts). Prices are in rupees there and in paise here.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const src = readFileSync(`${root}/apps/web-console-next/src/components/ks-pantry/catalogue.ts`, "utf8");
const all = [...src.matchAll(/^\s*c\("([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", ([\d.]+), ([\d.]+), (\d+)\)/gm)]
  .map(([, id, name, category, unit, quantity, price, days]) => ({ id, name, category, unit, quantity: +quantity, priceMinor: Math.round(price * 100), days: +days }));
writeFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../app/src/main/assets/foods.json"), JSON.stringify(all));
console.log(`${all.length} foods`);
