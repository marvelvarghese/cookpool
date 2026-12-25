// The website's built-in recipes, as the app's own asset: node tools/catalogue.mjs (reads recipe-catalogue.ts, writes assets/catalogue.json)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const ts = readFileSync(new URL("../../../web-console-next/src/components/ks/recipe-catalogue.ts", import.meta.url), "utf8");
const from = ts.indexOf("= [", ts.indexOf("CATALOGUE_SPECS:")) + 2;
const specs = new Function(`return ${ts.slice(from, ts.indexOf("\n];", from) + 2)}`)();
const out = new URL("../app/src/main/assets/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("catalogue.json", out), JSON.stringify(specs));
console.log(`${specs.length} recipes`);
