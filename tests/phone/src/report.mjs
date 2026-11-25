#!/usr/bin/env node
/**
 * cookpool-native NV-2: turn results/*.json into one Markdown table, the
 * budgets beside each number (specs/epics/cookpool-native/design.md). Prints
 * it, and appends it to the GitHub job summary when there is one.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "results");
const rows = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
  : [];

// The design's budgets. A launch budget applies to the warm launch only.
const BUDGET = { warmPaintedMs: 400, longestFrame: 32, tapMax: 16 };
const mark = (ok) => (ok ? "✅" : "❌");
const ms = (n) => (n === null || n === undefined ? "—" : `${Math.round(n)}`);

const order = ["cold-open-signed-out", "cold-launch", "warm-launch", "tab-switch", "kitchen-pick", "paid-a-bill", "open-dish"];
rows.sort((a, b) => a.phone.localeCompare(b.phone) || order.indexOf(a.journey) - order.indexOf(b.journey));

const lines = [
  "## Phone harness (cookpool-native NV-2)",
  "",
  rows.length === 0 ? "No results: every journey was skipped or failed before measuring." : "",
  rows.some((r) => !r.signedIn) ? "> Signed out: `PHONE_TOKEN` is not set, so only the launch of /login ran." : "",
  "",
  "| Phone | Journey | Painted ms | Skeleton | Longest frame ms | Dropped (>32 ms) | Tap → paint max / p75 ms | LCP ms | CLS |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => {
    const painted = r.paintedMs === undefined ? "—" : r.journey === "warm-launch" ? `${ms(r.paintedMs)} ${mark(r.paintedMs <= BUDGET.warmPaintedMs && !r.hadSkeleton)}` : ms(r.paintedMs);
    const phone = `${r.phone}${r.throttled ? " (4× CPU, 4G)" : ""}`;
    const frame = `${ms(r.longestFrame)} ${mark(r.longestFrame <= BUDGET.longestFrame)}`;
    const tap = r.taps ? `${ms(r.tapMax)} / ${ms(r.tapP75)} ${mark(r.tapMax <= BUDGET.tapMax)}` : "—";
    return `| ${phone} | ${r.journey}${r.note ? ` (${r.note})` : ""} | ${painted} | ${r.hadSkeleton ? "yes" : "no"} | ${frame} | ${r.dropped}/${r.frames} | ${tap} | ${ms(r.lcp)} | ${r.cls ?? "—"} |`;
  }),
  "",
  "Budgets: warm launch painted ≤ 400 ms with no skeleton; no frame over 32 ms; tap → paint ≤ 16 ms. Advisory until NV-16.",
].filter((l, i, a) => !(l === "" && a[i - 1] === ""));

const md = lines.join("\n") + "\n";
process.stdout.write(md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
