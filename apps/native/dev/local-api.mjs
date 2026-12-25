#!/usr/bin/env node
// Runs CookPool's own Workers on this machine for the native app, over one
// local D1, with a stand-in for SplitEco. Nothing here talks to stage or prod.
//
//   node apps/native/dev/local-api.mjs            start on :8788 (SplitEco stand-in on :8789)
//   node apps/native/dev/local-api.mjs --reset    wipe the local data first
//
// Then, in another terminal: node apps/native/dev/seed.mjs
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runSchedule } from "./schedule.mjs";
import { startStandIn } from "./spliteco-stand-in.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const out = join(here, ".local");
const state = join(out, "state");
const wrangler = join(root, "apps/api-edge/node_modules/.bin/wrangler");
const PREFIX = "cookpool-";
const port = Number(process.env.PORT ?? 8788);
const standInPort = Number(process.env.STAND_IN_PORT ?? 8789);
const api = `http://127.0.0.1:${port}`;

if (process.argv.includes("--reset")) rmSync(out, { recursive: true, force: true });
mkdirSync(state, { recursive: true });

// Keys made here for this machine only; they open nothing else.
const keysFile = join(out, "keys.json");
if (!existsSync(keysFile)) {
  const hex = (n) => randomBytes(n).toString("hex");
  writeFileSync(keysFile, JSON.stringify({ SPLITECO_CLIENT_ID: "cookpool-local", SPLITECO_CLIENT_SECRET: hex(24), SPLITECO_TOKEN_KEY: hex(32), OAUTH_STATE_SECRET: hex(32) }), { mode: 0o600 });
}
const keys = JSON.parse(readFileSync(keysFile, "utf8"));
const issuer = `http://127.0.0.1:${standInPort}`;

const WORKERS = ["api-edge", "identity-worker", "membership-worker", "policy-worker", "kitchen-worker", "notifications-worker", "events-worker"];
const VARS = {
  "identity-worker": { SPLITECO_ISSUER: issuer, OAUTH_REDIRECT_BASE_URL: api, ...keys },
  "kitchen-worker": { SPLITECO_ISSUER: issuer, SPLITECO_APP_URL: `http://10.0.2.2:${standInPort}` },
};
const have = new Set(WORKERS.map((w) => PREFIX + w));

/** JSONC to JSON: drops comments (not the // inside strings) and trailing commas. */
const parse = (s) =>
  JSON.parse(
    s
      .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, str) => str ?? "")
      .replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (_, str, end) => str ?? end),
  );
const write = (name, cfg) => {
  const file = join(out, `${name}.json`);
  writeFileSync(file, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  return file;
};

const configs = WORKERS.map((w) => {
  const dir = join(root, "apps", w);
  const template = join(dir, "wrangler.template.jsonc");
  const cfg = parse(readFileSync(existsSync(template) ? template : join(dir, "wrangler.jsonc"), "utf8"));
  const stage = cfg.env?.stage ?? {};
  for (const k of ["env", "placement", "workers_dev", "routes", "triggers"]) delete cfg[k];
  cfg.main = join(dir, cfg.main);
  cfg.vars = { ...cfg.vars, ...VARS[w] };
  if (stage.d1_databases) cfg.d1_databases = [{ binding: "PLATFORM_DB", database_name: "native-local", database_id: "native-local" }];
  if (stage.kv_namespaces) cfg.kv_namespaces = [{ binding: "IDEMPOTENCY_KV", id: "native-local" }];
  for (const k of ["durable_objects", "migrations"]) if (stage[k]) cfg[k] = stage[k];
  const services = (stage.services ?? [])
    .map((s) => ({ binding: s.binding, service: s.service.replace(/-stage$/, "") }))
    .filter((s) => have.has(s.service));
  if (services.length) cfg.services = services;
  return write(w, cfg);
});

const marker = join(out, "migrated.json");
const done = new Set(existsSync(marker) ? JSON.parse(readFileSync(marker, "utf8")) : []);
const migrations = join(root, "packages/db/src/migrations");
for (const id of readdirSync(migrations).sort()) {
  const sql = join(migrations, id, "up.sql");
  if (done.has(id) || !existsSync(sql)) continue;
  const r = spawnSync(wrangler, ["d1", "execute", "native-local", "--local", "--yes", "-c", configs[0], "--persist-to", state, "--file", sql], { encoding: "utf8", cwd: out });
  if (r.status !== 0) {
    console.error(`migration ${id} failed\n${r.stdout}\n${r.stderr}`);
    process.exit(1);
  }
  done.add(id);
  writeFileSync(marker, JSON.stringify([...done]));
}
console.log(`local database ready (${done.size} migrations)`);

startStandIn({ dir: out, port: standInPort, api, clientId: keys.SPLITECO_CLIENT_ID, clientSecret: keys.SPLITECO_CLIENT_SECRET });

const env = { ...process.env, WRANGLER_SEND_METRICS: "false", X_LOCAL_EXPLORER: "true", CI: "1" };
const child = spawn(wrangler, ["dev", ...configs.flatMap((c) => ["-c", c]), "--persist-to", state, "--port", String(port), "--ip", "127.0.0.1", "--show-interactive-dev-session=false"], { stdio: ["ignore", "inherit", "inherit"], cwd: out, env });
// Schedules don't run by themselves here: once a minute, ask wrangler to run the kitchen's
// (timers, and finished bills going to the SplitEco stand-in).
const cron = setInterval(() => runSchedule(api).catch(() => {}), 60_000);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
child.on("exit", (c) => {
  clearInterval(cron);
  process.exit(c ?? 0);
});
