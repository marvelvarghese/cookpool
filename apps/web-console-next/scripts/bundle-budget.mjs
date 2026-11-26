#!/usr/bin/env node
// cookpool-native NV-5: the tabs' JavaScript, measured on every build and held
// under a ceiling. Reads `.next/app-build-manifest.json` after `next build`,
// sums the gzip size of every file a tab's first load downloads (the layout
// chunks included), prints the table, and fails the build when a tab is over
// its ceiling in `bundle-budget.json`. Raise a ceiling only on purpose, in the
// same pull request that needs it, and say why there.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "..");
const budget = JSON.parse(fs.readFileSync(path.join(app, "bundle-budget.json"), "utf8"));
const manifestPath = path.join(app, ".next", "app-build-manifest.json");
if (!fs.existsSync(manifestPath)) {
  console.error("bundle-budget: no .next/app-build-manifest.json (run next build first)");
  process.exit(1);
}
const pages = JSON.parse(fs.readFileSync(manifestPath, "utf8")).pages;

/** gzip kB of a tab's first load: every file its page entry lists (shared, layout and page chunks). */
export function firstLoadKb(entry) {
  const files = pages[entry];
  if (!files) return null;
  let bytes = 0;
  for (const f of new Set(files)) {
    if (!f.endsWith(".js")) continue;
    bytes += zlib.gzipSync(fs.readFileSync(path.join(app, ".next", f)), { level: 9 }).length;
  }
  return Math.round(bytes / 1024);
}

const rows = [];
let over = false;
for (const [tab, { entry, ceilingKb, baselineKb }] of Object.entries(budget.tabs)) {
  const kb = firstLoadKb(entry);
  if (kb === null) {
    console.error(`bundle-budget: ${tab}: no entry ${entry} in the build`);
    over = true;
    continue;
  }
  const bad = kb > ceilingKb;
  over ||= bad;
  const change = baselineKb ? `${Math.round(((kb - baselineKb) / baselineKb) * 100)}%` : "";
  rows.push(`| ${tab} | ${kb} kB | ${ceilingKb} kB | ${baselineKb ?? ""} kB | ${change} | ${bad ? "❌ over" : "✅"} |`);
}
const table = ["", "Tab JavaScript, first load (gzip)", "", "| Tab | Now | Ceiling | NV-5 baseline | vs baseline | |", "|---|---|---|---|---|---|", ...rows, ""].join("\n");
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + "\n");
if (over) {
  console.error("bundle-budget: a tab is over its ceiling (bundle-budget.json). Make it lighter, or raise the ceiling on purpose and say why.");
  process.exit(1);
}
