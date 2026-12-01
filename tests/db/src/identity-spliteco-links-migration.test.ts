import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { manifest } from "@saas/db";
import { D1ApiAdapter } from "@saas/db/runner";

// Sign-in is SplitEco's (cookpool-on-spliteco SX-3): 640 adds
// identity_spliteco_links and drops the passkey and login-code tables.

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");
const ID = "640_identity_spliteco_links";

const DROPPED = ["identity_passkey_challenges", "identity_passkeys", "identity_login_challenges"];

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
  it("is registered under identity, last, with the up.sql's checksum", () => {
    const entry = manifest.migrations.find((m) => m.id === ID);
    expect(entry).toBeDefined();
    expect(entry!.context).toBe("identity");
    expect(manifest.migrations[manifest.migrations.length - 1]!.id).toBe(ID);
    expect(entry!.checksum).toBe(createHash("sha256").update(readFileSync(resolve(MIGRATIONS_ROOT, `${ID}/up.sql`))).digest("hex"));
  });

  it("adds identity_spliteco_links, drops the sign-in tables, and reruns as a no-op", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    apply(db, (id) => id !== ID);
    const before = tables(db);
    for (const t of DROPPED) expect(before).toContain(t);
    apply(db, (id) => id === ID);
    const after = tables(db);
    expect(before.filter((t) => !after.includes(t)).sort()).toEqual([...DROPPED].sort());
    expect(after.filter((t) => !before.includes(t))).toEqual(["identity_spliteco_links"]);
    apply(db, (id) => id === ID);
    expect(tables(db)).toEqual(after);
  });

  it("keeps one link per SplitEco sub", () => {
    const db = new DatabaseSync(":memory:");
    apply(db, () => true);
    const now = new Date().toISOString();
    db.prepare("INSERT INTO identity_users (id, email, email_lower) VALUES (?, ?, ?)").run("u1", "a@x.test", "a@x.test");
    db.prepare("INSERT INTO identity_users (id, email, email_lower) VALUES (?, ?, ?)").run("u2", "b@x.test", "b@x.test");
    const insert = db.prepare(
      "INSERT INTO identity_spliteco_links (user_id, spliteco_sub, access_token_enc, access_expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    insert.run("u1", "sub_1", "{}", now, now, now);
    expect(() => insert.run("u2", "sub_1", "{}", now, now, now)).toThrow();
  });
});
