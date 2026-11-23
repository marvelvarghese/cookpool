import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifest } from "@saas/db";
import { D1ApiAdapter } from "@saas/db/runner";

// How a dish is served (cookpool-masala TM-10): 620_kitchen_dish_serving.

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");
const ID = "620_kitchen_dish_serving";
const raw = () => readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`), "utf8");

function migrated(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const m of manifest.migrations) {
    for (const statement of D1ApiAdapter.splitStatements(readFileSync(join(MIGRATIONS_ROOT, m.path), "utf8"))) db.exec(statement);
  }
  return db;
}

describe("620_kitchen_dish_serving", () => {
  it("is registered under kitchen, last, with the up.sql's checksum", () => {
    const entry = manifest.migrations.find((m) => m.id === ID);
    expect(entry).toBeDefined();
    expect(entry!.context).toBe("kitchen");
    expect(manifest.migrations[manifest.migrations.length - 1]!.id).toBe(ID);
    expect(entry!.checksum).toBe(createHash("sha256").update(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`))).digest("hex"));
  });

  it("only adds two columns to kitchen_dishes", () => {
    const sql = raw().replace(/--.*$/gm, "");
    expect(sql.match(/ALTER TABLE kitchen_dishes ADD COLUMN/g)).toHaveLength(2);
    expect(sql).not.toMatch(/CREATE TABLE|DROP|UPDATE/);
  });

  it("gives every dish portion / 500 by default and checks the word and the step", () => {
    const db = migrated();
    const cols = db.prepare("PRAGMA table_info(kitchen_dishes)").all() as { name: string; dflt_value: string | null; notnull: number }[];
    const word = cols.find((c) => c.name === "serving_word")!;
    const step = cols.find((c) => c.name === "serving_per_half_milli")!;
    expect([word.notnull, word.dflt_value]).toEqual([1, "'portion'"]);
    expect([step.notnull, step.dflt_value]).toEqual([1, "500"]);
    expect(raw()).toContain("CHECK (serving_word IN ('portion', 'bowl', 'plate', 'piece', 'g'))");
    expect(raw()).toContain("CHECK (serving_per_half_milli > 0)");
  });
});
