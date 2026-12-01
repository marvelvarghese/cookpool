import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifest } from "@saas/db";
import { D1ApiAdapter } from "@saas/db/runner";

// The clean-up (cookpool-on-spliteco SX-2): 630_drop_spliteco_tripeco drops
// what migrations 530, 540, 550, 560 and 610 created, and nothing else.

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");
const ID = "630_drop_spliteco_tripeco";

const DROPPED = [
  "ledger_txn_items",
  "ledger_txn_item_shares",
  "ledger_txn_adjustments",
  "ledger_comments",
  "ledger_reminders",
  "spliteco_profiles",
  "spliteco_group_settings",
  "ledger_live_sessions",
  "ledger_live_claims",
  "ledger_live_presence",
  "ledger_drafts",
  "tripeco_vehicles",
  "tripeco_fuel_logs",
  "tripeco_rides",
  "tripeco_ride_riders",
  "tripeco_ride_extras",
  "tripeco_photos",
];

function apply(db: DatabaseSync, upTo: (id: string) => boolean): void {
  for (const m of manifest.migrations) {
    if (!upTo(m.id)) continue;
    for (const statement of D1ApiAdapter.splitStatements(readFileSync(join(MIGRATIONS_ROOT, m.path), "utf8"))) db.exec(statement);
  }
}

function tables(db: DatabaseSync): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as Array<{ name: string }>).map((r) => r.name);
}

describe(ID, () => {
  it("is registered under kitchen, last, with the up.sql's checksum", () => {
    const entry = manifest.migrations.find((m) => m.id === ID);
    expect(entry).toBeDefined();
    expect(entry!.context).toBe("kitchen");
    expect(manifest.migrations[manifest.migrations.length - 1]!.id).toBe(ID);
    expect(entry!.checksum).toBe(createHash("sha256").update(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`))).digest("hex"));
  });

  it("drops exactly the Spliteco and Tripeco tables, with foreign keys on, and leaves every other table", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    apply(db, (id) => id !== ID);
    const before = tables(db);
    for (const t of DROPPED) expect(before).toContain(t);
    apply(db, (id) => id === ID);
    const after = tables(db);
    expect(before.filter((t) => !after.includes(t)).sort()).toEqual([...DROPPED].sort());
    // A rerun is a no-op.
    apply(db, (id) => id === ID);
    expect(tables(db)).toEqual(after);
  });
});
