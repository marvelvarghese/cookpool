import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifest } from "@saas/db";
import { D1ApiAdapter } from "@saas/db/runner";
import { createSqlExecutor } from "@saas/db/d1";
import { createKitchenSplitecoGroupsRepository } from "@saas/db/kitchen";

// A kitchen is a SplitEco group (cookpool-on-spliteco SX-4): 650 adds
// kitchen_spliteco_groups, one row per kitchen, unique on the SplitEco group.

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");
const ID = "650_kitchen_spliteco_groups";

function migrated(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const m of manifest.migrations) {
    for (const statement of D1ApiAdapter.splitStatements(readFileSync(join(MIGRATIONS_ROOT, m.path), "utf8"))) db.exec(statement);
  }
  return db;
}

/** A D1 binding over node:sqlite, enough for the executor. */
function d1(db: DatabaseSync): Parameters<typeof createSqlExecutor>[0] {
  const prepare = (sql: string) => {
    let values: unknown[] = [];
    const stmt = {
      bind(...v: unknown[]) {
        values = v;
        return stmt;
      },
      async all() {
        return { results: db.prepare(sql).all(...(values as never[])), success: true, meta: {} };
      },
      async run() {
        db.prepare(sql).run(...(values as never[]));
        return { results: [], success: true, meta: {} };
      },
    };
    return stmt;
  };
  return { prepare, batch: async () => [] } as unknown as Parameters<typeof createSqlExecutor>[0];
}

describe(ID, () => {
  it("is registered under kitchen, last, with the up.sql's checksum", () => {
    const entry = manifest.migrations.find((m) => m.id === ID);
    expect(entry).toBeDefined();
    expect(entry!.context).toBe("kitchen");
    expect(manifest.migrations[manifest.migrations.length - 1]!.id).toBe(ID);
    expect(entry!.checksum).toBe(createHash("sha256").update(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`))).digest("hex"));
  });

  it("links a kitchen to one SplitEco group, refusing a second kitchen for the same group", async () => {
    const db = migrated();
    const executor = createSqlExecutor(d1(db));
    const repo = createKitchenSplitecoGroupsRepository(executor);
    const now = new Date("2026-12-01T00:00:00.000Z");
    const base = { name: "Flat 4B", splitecoOrgId: "org_se", linkedBy: "usr_a", now };
    const first = await repo.link({ ...base, orgId: "k1", slug: "flat-4b-a", splitecoGroupId: "grp_1" });
    expect(first).toMatchObject({ ok: true, kitchen: { orgId: "k1", splitecoGroupId: "grp_1", linkedBy: "usr_a" } });
    expect(await repo.link({ ...base, orgId: "k2", slug: "flat-4b-b", splitecoGroupId: "grp_1" })).toEqual({ ok: false, reason: "group_taken" });
    expect(await repo.link({ ...base, orgId: "k3", slug: "flat-4b-a", splitecoGroupId: "grp_2" })).toEqual({ ok: false, reason: "slug_taken" });
    expect((await repo.byGroupIds(["grp_1", "grp_9"])).map((k) => k.orgId)).toEqual(["k1"]);
    await repo.rename("k1", "Flat 5C", now);
    expect((await repo.byOrgId("k1"))?.name).toBe("Flat 5C");
  });

  it("reruns as a no-op", () => {
    const db = migrated();
    for (const statement of D1ApiAdapter.splitStatements(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`), "utf8"))) db.exec(statement);
  });
});
