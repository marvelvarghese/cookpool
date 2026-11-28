import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifest } from "@saas/db";
import { D1ApiAdapter } from "@saas/db/runner";

// Item usage splits (item-usage-splits IU-1): 630_kitchen_move_edits.

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");
const ID = "630_kitchen_move_edits";
const raw = () => readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`), "utf8");

function migrated(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const m of manifest.migrations) {
    for (const statement of D1ApiAdapter.splitStatements(readFileSync(join(MIGRATIONS_ROOT, m.path), "utf8"))) db.exec(statement);
  }
  return db;
}

describe("630_kitchen_move_edits", () => {
  it("is registered under kitchen, last, with the up.sql's checksum", () => {
    const entry = manifest.migrations.find((m) => m.id === ID);
    expect(entry).toBeDefined();
    expect(entry!.context).toBe("kitchen");
    expect(manifest.migrations[manifest.migrations.length - 1]!.id).toBe(ID);
    expect(entry!.checksum).toBe(createHash("sha256").update(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`))).digest("hex"));
  });

  it("adds nullable weights and revises columns plus partial unique index on revises", () => {
    const db = migrated();
    const cols = db.prepare("PRAGMA table_info(kitchen_stock_moves)").all() as { name: string; notnull: number }[];
    const weights = cols.find((c) => c.name === "weights");
    const revises = cols.find((c) => c.name === "revises");
    expect(weights?.notnull).toBe(0);
    expect(revises?.notnull).toBe(0);
    const indexes = db.prepare("PRAGMA index_list(kitchen_stock_moves)").all() as { name: string; unique: number }[];
    const uq = indexes.find((i) => i.name === "kitchen_stock_moves_revises_uq");
    expect(uq?.unique).toBe(1);
    db.close();
  });

  it("enforces JSON array CHECK on weights and unique revises", () => {
    const db = migrated();
    const now = "2026-11-28T00:00:00.000Z";
    db.prepare(
      `INSERT INTO kitchen_items (id, owner_kind, owner_subject_id, org_id, name, category, dimension, display_unit,
         qty_bought_milli, qty_left_milli, price_minor, cost_taken_minor, currency, paid_by, bought_on,
         state, version, created_by, idem_key, created_at, updated_at)
       VALUES ('itm1', 'user', 'usr_1', NULL, 'Milk', 'Dairy', 'volume', 'L', 1000000, 1000000, 6000, 0, 'INR', 'usr_1', '2026-11-28',
         'active', 0, 'usr_1', 'k1', ?, ?)`,
    ).run(now, now);

    // Invalid weights (not an array) fails CHECK.
    expect(() =>
      db
        .prepare(
          `INSERT INTO kitchen_stock_moves (id, item_id, kind, qty_milli, cost_minor, actor, weights, created_at)
           VALUES ('m_bad', 'itm1', 'use', 100000, 600, 'usr_1', '{"a":1}', ?)`,
        )
        .run(now),
    ).toThrow(/CHECK/);

    // Valid move + first revision succeed; second revision of same move fails UNIQUE.
    db.prepare(
      `INSERT INTO kitchen_stock_moves (id, item_id, kind, qty_milli, cost_minor, actor, weights, created_at)
       VALUES ('m1', 'itm1', 'use', 100000, 600, 'usr_1', '[2,1]', ?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO kitchen_stock_moves (id, item_id, kind, qty_milli, cost_minor, actor, revises, created_at)
       VALUES ('m2', 'itm1', 'use', 200000, 1200, 'usr_1', 'm1', ?)`,
    ).run(now);
    expect(() =>
      db
        .prepare(
          `INSERT INTO kitchen_stock_moves (id, item_id, kind, qty_milli, cost_minor, actor, revises, created_at)
           VALUES ('m3', 'itm1', 'use', 300000, 1800, 'usr_1', 'm1', ?)`,
        )
        .run(now),
    ).toThrow(/UNIQUE/);
    db.close();
  });
});
