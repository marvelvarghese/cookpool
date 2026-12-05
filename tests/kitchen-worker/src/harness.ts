// The kitchen-worker test harness: the real router over a real SQLite engine.
//
//   - PLATFORM_DB is a D1 binding over an in-memory `node:sqlite` database
//     with every migration in the manifest applied, in manifest order, through
//     the runner's own statement splitter. D1 is SQLite, so a statement this
//     engine accepts is one D1 accepts; a repository bug shows up as a failing
//     route, not as a mock that agreed with it.
//   - POLICY_WORKER runs the real policy engine (@saas/policy-engine), so a
//     test exercises the actual kitchen.* grants, not a stubbed allow.
//   - SPLITECO_API is a fake SplitEco (cookpool-on-spliteco SX-4): a kitchen is a
//     SplitEco group, and its members and roles are read from there. `grant`
//     links the test's group to a SplitEco group (kitchen_spliteco_groups)
//     and puts the person in it — owner and admin as SplitEco admin, builder
//     and viewer as member (SplitEco has no viewer); billing_admin is not in it. `rosterCalls` counts
//     group reads (GET …/groups/{id}) and `groupsCalls` group lists (GET
//     …/groups); `failGroups` makes the list fail. `splitecoGroup` reads the
//     fake's state, `splitecoUnauthorized` makes every call answer 401.
//   - IDENTITY_WORKER also mints SplitEco tokens (/v1/internal/spliteco/token),
//     records disconnects, and answers who is who
//     (/v1/internal/spliteco/people): every subject the test grants has a
//     SplitEco sub `sub_<subject>`.
//   - IDENTITY_WORKER answers the people lookup
//     (/v1/internal/identity/users/lookup) from profiles the test fills with
//     `profile` (CP-9); `failIdentity` makes it fail.
//   - NOTIFICATIONS_WORKER answers notifications-worker's enqueue route
//     (POST /v1/notifications, CP-18) and records every request in
//     `notifications`: the internal actor it came from, the body, and whether
//     its idempotency key had been seen in that org before (`replayed`) — the
//     uniqueness notifications-worker keeps. `failNotifications` makes it 500.
//   - `beforeNextBatch` runs a write right before the worker's next D1 batch:
//     another request landing between this one's read and its write, which
//     is how a test races two writers deterministically.
//
// Every request goes through `route`, exactly as api-edge's service binding
// delivers it: actor headers set, the edge's path and method unchanged.

import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { authorize } from "@saas/policy-engine";
import type { AuthorizationRequest, OrganizationRole } from "@saas/contracts/policy";
import type { UsersLookupRequest, UsersLookupResponse } from "@saas/contracts/auth";
import type { EnqueueNotificationRequest } from "@saas/contracts/notifications";
import { manifest } from "@saas/db";
import { asUuid, type Uuid } from "@saas/db/ids";
import { D1ApiAdapter } from "@saas/db/runner";
import { route } from "@kitchen-worker/router";
import type { Env } from "@kitchen-worker/env";
import type { KitchenDeps } from "@kitchen-worker/context";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_ROOT = resolve(__dirname, "../../..", "packages/db/src/migrations");

/** An in-memory SQLite database with every manifest migration applied. */
export function migratedDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const migration of manifest.migrations) {
    const sql = readFileSync(join(MIGRATIONS_ROOT, migration.path), "utf8");
    for (const statement of D1ApiAdapter.splitStatements(sql)) db.exec(statement);
  }
  return db;
}

/** Seams into the D1 double. */
export interface D1Hooks {
  /** Runs before each batch, outside its transaction (as a concurrent request's write would). */
  beforeBatch?: () => void;
}

/** A D1 binding backed by `db` — the subset the SQL executor uses. */
export function d1Over(db: DatabaseSync, hooks: D1Hooks = {}): D1Database {
  return {
    prepare(query: string) {
      let bound: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          bound = values;
          return statement;
        },
        run<T>() {
          return { results: db.prepare(query).all(...(bound as never[])) as T[], success: true };
        },
        all<T>() {
          return Promise.resolve(statement.run<T>());
        },
      };
      return statement;
    },
    // D1's batch is one implicit transaction: all statements apply or none do,
    // and nothing else runs in between — concurrent requests' batches are
    // serialized. So the statements run synchronously here: two requests
    // racing never interleave inside one transaction.
    async batch(statements: Array<{ run(): unknown }>) {
      hooks.beforeBatch?.();
      db.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.run());
        db.exec("COMMIT");
        return results;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  } as unknown as D1Database;
}

function fetcher(handle: (url: string, init: RequestInit) => Promise<Response>): Fetcher {
  return {
    async fetch(input: string | Request | URL, init?: RequestInit): Promise<Response> {
      if (input instanceof Request && !init) {
        // A service-binding call (splitecoFetch) arrives as one Request.
        const body = input.method === "GET" || input.method === "HEAD" ? undefined : await input.text();
        return handle(input.url, { method: input.method, headers: input.headers, ...(body !== undefined ? { body } : {}) });
      }
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return handle(url, init ?? {});
    },
    connect() {
      throw new Error("not implemented");
    },
  } as unknown as Fetcher;
}

/** A group: its stored UUID, the `org_…` id the API uses, and its name and slug. */
export interface Group {
  id: Uuid;
  publicId: string;
  name: string;
  slug: string;
}

export function newGroup(name = "Flat 4B"): Group {
  const id = asUuid(randomUUID());
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id.slice(0, 4)}`;
  return { id, publicId: `org_${id.replace(/-/g, "")}`, name, slug };
}

export interface CallOptions {
  /** The actor's subject id (`usr_…`); `null` sends no actor headers. */
  as: string | null;
  /** JSON-encoded as the body. */
  body?: unknown;
  /** Sent as is (for malformed bodies); wins over `body`. */
  rawBody?: string;
  /** Bytes sent as they are (AI-5's voice clips), with `headers`' content-type or none; wins over both. */
  bytes?: Uint8Array;
  headers?: Record<string, string>;
}

export interface Harness {
  db: DatabaseSync;
  env: Env;
  /** Give `subjectId` `role` in `group` (replacing any role it had there). */
  grant(subjectId: string, group: Group, role: OrganizationRole): void;
  /** Take `subjectId` out of `group` (they left, or were removed). */
  revoke(subjectId: string, group: Group): void;
  /** How many times the worker fetched a group's roster. */
  readonly rosterCalls: number;
  /** How many times the worker fetched a person's groups. */
  readonly groupsCalls: number;
  /** While true, the person's-groups fetch answers 500. */
  failGroups: boolean;
  /** The fake SplitEco group behind `group` (null before any grant). */
  splitecoGroup(group: Group): FakeSplitecoGroup | null;
  /** Every SplitEco request, in order: method and path (after the issuer). */
  splitecoRequests: Array<{ method: string; path: string; as: string; body: unknown }>;
  /** While true, SplitEco answers 401 to everything (the person disconnected Cookpool there). */
  splitecoUnauthorized: boolean;
  /** SplitEco's expenses (SX-6), deleted ones included. */
  splitecoExpenses: FakeSplitecoExpense[];
  /** While true, every expense call answers 503 (SplitEco is down). */
  splitecoExpensesDown: boolean;
  /** The next expense write is applied but its answer is lost (a 503 after the write). */
  splitecoDropNextAnswer: boolean;
  /** SplitEco's `/scan` answer (SX-7): `scan` as its `data.scan`, or a status to fail with. */
  splitecoScan: { scan: unknown } | { status: number };
  /** SplitEco's group balances answer (SX-7): its `data`, or a status to fail with. */
  splitecoBalances: { data: unknown } | { status: number };
  /** SplitEco's payment handles (KS-9): its `data.handles`, or a status to fail with. */
  splitecoPaymentHandles: { handles: unknown[] } | { status: number };
  /** Someone edits (or deletes) an expense in SplitEco itself. */
  editInSpliteco(expenseId: string, by: string, change?: "edit" | "delete"): void;
  /** Every `usr_…` identity was told to disconnect from SplitEco. */
  disconnected: string[];
  /** Every authorization decision the policy engine made, in order. */
  decisions: Array<{ request: AuthorizationRequest; allow: boolean }>;
  /**
   * Run `write` right before the worker's next D1 batch — after the request
   * has read what it computes from, before it writes. Queue several to land
   * one before each of the next batches.
   */
  beforeNextBatch(write: (db: DatabaseSync) => void): void;
  /** Send one request through the worker's router. */
  call(method: string, path: string, opts: CallOptions): Promise<Response>;
  close(): void;
  /** Give `subjectId` a profile in identity (CP-9): what the people lookup answers. */
  profile(subjectId: string, profile: { displayName: string | null; email: string }): void;
  /** How many times the worker asked identity for names. */
  readonly identityCalls: number;
  /** While true, the identity lookup answers 500. */
  failIdentity: boolean;
  /** Every enqueue the worker asked notifications-worker for, in order (CP-18). */
  notifications: RecordedNotification[];
  /** While true, the enqueue route answers 500. */
  failNotifications: boolean;
}

/** One SplitEco group in the fake. */
export interface FakeSplitecoGroup {
  id: string;
  orgId: string;
  name: string;
  type: string;
  archivedAt: string | null;
  members: Array<{ id: string; groupId: string; userId: string; displayName: string; email: string | null; avatarColor: string; role: "admin" | "member"; joinedAt: string }>;
}

/** One expense in the fake SplitEco (SX-6). */
export interface FakeSplitecoExpense {
  id: string;
  groupId: string;
  description: string;
  currency: string;
  amountCents: number;
  splitMethod: string;
  status: string;
  payers: Array<{ userId: string; paidCents: number }>;
  participants: Array<{ userId: string; items: Array<{ label: string; amountCents: number }> }>;
  notes: string | null;
  source: string | null;
  sourceRef: string | null;
  expenseDate?: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string | null;
  deletedAt: string | null;
}

/** The SplitEco sub the harness gives a Cookpool subject. */
export function subOf(subjectId: string): string {
  return `sub_${subjectId}`;
}

/** The SplitEco organization every fake group lives in. */
export const SPLITECO_ORG = "org_spliteco";

/** One enqueue the worker sent to notifications-worker. */
export interface RecordedNotification {
  /** `x-internal-actor`: who called. */
  internalActor: string | null;
  request: EnqueueNotificationRequest;
  /** The key had already been used in this org: notifications-worker would send nothing more. */
  replayed: boolean;
}

export interface HarnessOptions {
  deps?: KitchenDeps;
  /** Bindings to replace; `undefined` removes one. */
  env?: Partial<Record<keyof Env, unknown>>;
}

export function createHarness(options: HarnessOptions = {}): Harness {
  const db = migratedDatabase();
  let closed = false;
  const decisions: Harness["decisions"] = [];
  const pendingWrites: Array<(db: DatabaseSync) => void> = [];

  let rosterCalls = 0;
  let groupsCalls = 0;
  const state = { failGroups: false, unauthorized: false, expensesDown: false, dropNextAnswer: false };
  let paymentHandles: Harness["splitecoPaymentHandles"] = { handles: [] };
  const sx7: { scan: Harness["splitecoScan"]; balances: Harness["splitecoBalances"] } = {
    scan: { scan: { kind: "other", confidence: 0, receipt: null, odometer: null, summary: "" } },
    balances: { data: { groupId: "", simplifyDebts: true, members: [], transfers: [], totalSpent: [] } },
  };
  const splitecoExpenses: FakeSplitecoExpense[] = [];
  const idempotent = new Map<string, Response>();
  let tick = 0;
  const stamp = () => new Date(Date.UTC(2026, 11, 2) + ++tick * 1000).toISOString();
  const splitecoGroups = new Map<string, FakeSplitecoGroup>();
  const splitecoRequests: Harness["splitecoRequests"] = [];
  const disconnected: string[] = [];
  const linked = new Set<string>();
  const splitecoIdOf = (group: Group) => `grp_${group.id.replace(/-/g, "")}`;
  const now = () => "2026-11-01T00:00:00.000Z";
  const groupJson = (g: FakeSplitecoGroup, status = 200) =>
    Response.json({ data: { group: g }, meta: { requestId: "req_spliteco", cursor: null } }, { status });
  const splitecoError = (status: number, code: string, message = code) =>
    Response.json({ error: { code, message, requestId: "req_spliteco" } }, { status });
  // SplitEco's API as one person (by the bearer token identity minted): a group
  // reads only for its members, as SplitEco's org check would refuse others.
  const splitecoWorker = fetcher(async (url, init) => {
    const method = init.method ?? "GET";
    const path = new URL(url).pathname;
    const auth = new Headers(init.headers).get("authorization") ?? "";
    const as = auth.replace(/^Bearer tok_/, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    splitecoRequests.push({ method, path, as, body });
    if (state.unauthorized || !auth.startsWith("Bearer tok_")) return splitecoError(401, "unauthenticated");
    const me = subOf(as);
    if (path === "/v1/organizations" && method === "GET") {
      return Response.json({ data: { organizations: [{ id: SPLITECO_ORG, name: "Home", slug: "home" }] }, meta: { requestId: "r", cursor: null } });
    }
    const m = path.match(/^\/v1\/organizations\/([^/]+)\/splits(\/.*)$/);
    if (!m || m[1] !== SPLITECO_ORG) return splitecoError(404, "not_found");
    const rest = m[2]!;
    // Expenses (SX-6): Cookpool's token is a partner's, so `source` is "cookpool".
    if (rest.startsWith("/expenses")) {
      if (state.expensesDown) return splitecoError(503, "unavailable");
      const key = new Headers(init.headers).get("idempotency-key");
      const memo = key ? `${as}|${key}` : null;
      if (memo && method !== "GET" && idempotent.has(memo)) return idempotent.get(memo)!.clone();
      const answer = (status: number, e: FakeSplitecoExpense) => {
        // SplitEco answers each person's share as `shares` (owedCents), as its API does.
        const shares = e.participants.map((p) => ({ userId: p.userId, owedCents: p.items.reduce((a, i) => a + i.amountCents, 0), shareInput: null }));
        const res = Response.json({ data: { expense: { ...e, shares } }, meta: { requestId: "r", cursor: null } }, { status });
        if (memo && method !== "GET") idempotent.set(memo, res.clone());
        if (method !== "GET" && state.dropNextAnswer) {
          state.dropNextAnswer = false;
          return splitecoError(503, "unavailable");
        }
        return res;
      };
      const url2 = new URL(url);
      if (rest === "/expenses" && method === "GET") {
        const groupId = url2.searchParams.get("groupId");
        const source = url2.searchParams.get("source");
        const expenses = splitecoExpenses
          .filter((e) => e.deletedAt === null && e.groupId === groupId && (!source || e.source === source))
          .map((e) => ({ ...e, shares: e.participants.map((p) => ({ userId: p.userId, owedCents: p.items.reduce((a, i) => a + i.amountCents, 0) })) }));
        return Response.json({ data: { expenses }, meta: { requestId: "r", cursor: null } });
      }
      if (rest === "/expenses" && method === "POST") {
        if (body?.status === "open") return splitecoError(400, "validation_failed");
        const g = splitecoGroups.get(String(body?.groupId));
        if (!g || !g.members.some((x) => x.userId === me)) return splitecoError(404, "not_found");
        const owed = (body.participants as FakeSplitecoExpense["participants"]).reduce((a, p) => a + p.items.reduce((b, i) => b + i.amountCents, 0), 0);
        const paid = (body.payers as FakeSplitecoExpense["payers"]).reduce((a, p) => a + p.paidCents, 0);
        if (owed !== body.amountCents || paid !== body.amountCents) return splitecoError(400, "validation_failed");
        const e: FakeSplitecoExpense = {
          id: `exp_${randomUUID().replace(/-/g, "")}`, groupId: g.id, description: body.description, currency: body.currency,
          amountCents: body.amountCents, splitMethod: body.splitMethod, status: "finalized", payers: body.payers,
          participants: body.participants, notes: body.notes ?? null, source: "cookpool", sourceRef: body.sourceRef ?? null, expenseDate: body.expenseDate,
          createdBy: me, updatedAt: stamp(), updatedBy: null, deletedAt: null,
        };
        splitecoExpenses.push(e);
        return answer(201, e);
      }
      const em = rest.match(/^\/expenses\/([^/]+)$/);
      const e = em ? splitecoExpenses.find((x) => x.id === decodeURIComponent(em[1]!)) : undefined;
      if (!e) return splitecoError(404, "not_found");
      if (method === "GET") return answer(200, e);
      if (e.deletedAt) return splitecoError(404, "not_found");
      if (method === "PATCH") {
        for (const k of ["description", "currency", "amountCents", "splitMethod", "payers", "participants", "notes", "sourceRef"] as const) {
          if (body?.[k] !== undefined) (e as unknown as Record<string, unknown>)[k] = body[k];
        }
        e.updatedAt = stamp();
        e.updatedBy = me;
        return answer(200, e);
      }
      if (method === "DELETE") {
        e.deletedAt = stamp();
        e.updatedAt = e.deletedAt;
        return answer(200, e);
      }
      return splitecoError(405, "unsupported");
    }
    // Scan (SX-7): SplitEco's AI reads the photo.
    if (rest === "/scan" && method === "POST") {
      if ("status" in sx7.scan) return splitecoError(sx7.scan.status, sx7.scan.status === 429 ? "rate_limited" : "unavailable");
      return Response.json({ data: { scan: sx7.scan.scan }, meta: { requestId: "r", cursor: null } });
    }
    if (rest === "/payment-handles" && method === "GET") {
      if ("status" in paymentHandles) return splitecoError(paymentHandles.status, "unavailable");
      return Response.json({ data: { handles: paymentHandles.handles }, meta: { requestId: "r", cursor: null } });
    }
    const bm = rest.match(/^\/groups\/([^/]+)\/balances$/);
    if (bm && method === "GET") {
      const g = splitecoGroups.get(decodeURIComponent(bm[1]!));
      if (!g || !g.members.some((x) => x.userId === me)) return splitecoError(404, "not_found");
      if ("status" in sx7.balances) return splitecoError(sx7.balances.status, "unavailable");
      return Response.json({ data: sx7.balances.data, meta: { requestId: "r", cursor: null } });
    }
    if (rest === "/groups" && method === "GET") {
      groupsCalls += 1;
      if (state.failGroups) return splitecoError(500, "internal_error");
      const groups = [...splitecoGroups.values()].filter((g) => g.members.some((x) => x.userId === me));
      return Response.json({ data: { groups }, meta: { requestId: "r", cursor: null } });
    }
    if (rest === "/groups" && method === "POST") {
      const id = `grp_${randomUUID().replace(/-/g, "")}`;
      const g: FakeSplitecoGroup = {
        id, orgId: SPLITECO_ORG, name: String(body?.name ?? ""), type: "other", archivedAt: null,
        members: [{ id: `gmb_${as}`, groupId: id, userId: me, displayName: as, email: null, avatarColor: "#000", role: "admin", joinedAt: now() }],
      };
      splitecoGroups.set(id, g);
      return groupJson(g, 201);
    }
    const gm = rest.match(/^\/groups\/([^/]+)(\/members(?:\/([^/]+))?)?$/);
    if (!gm) return splitecoError(404, "not_found");
    const g = splitecoGroups.get(decodeURIComponent(gm[1]!));
    if (!g || !g.members.some((x) => x.userId === me)) return splitecoError(404, "not_found");
    if (!gm[2] && method === "GET") {
      rosterCalls += 1;
      return groupJson(g);
    }
    if (!gm[2] && method === "PATCH") {
      g.name = String(body?.name ?? g.name);
      return groupJson(g);
    }
    if (gm[2] && !gm[3] && method === "POST") {
      const userId = typeof body?.userId === "string" ? body.userId : `frn_${randomUUID().slice(0, 8)}`;
      if (!g.members.some((x) => x.userId === userId)) {
        g.members.push({
          id: `gmb_${userId}`, groupId: g.id, userId, displayName: String(body?.displayName ?? ""),
          email: typeof body?.email === "string" ? body.email : null, avatarColor: "#000",
          role: body?.role === "admin" ? "admin" : "member", joinedAt: now(),
        });
      }
      return groupJson(g);
    }
    if (gm[3] && method === "DELETE") {
      const who = decodeURIComponent(gm[3]);
      const at = g.members.findIndex((x) => x.userId === who);
      if (at < 0) return splitecoError(404, "not_found", "Member not found in this group");
      if (who.endsWith("_owes")) return splitecoError(409, "precondition_failed", "This person still has a balance in the group. Settle up before removing them.");
      g.members.splice(at, 1);
      return groupJson(g);
    }
    return splitecoError(405, "unsupported");
  });

  /** Link `group` to a SplitEco group the first time it is granted, linked by that first person. */
  function ensureLinked(group: Group, subjectId: string): FakeSplitecoGroup {
    const id = splitecoIdOf(group);
    let g = splitecoGroups.get(id);
    if (!g) {
      g = { id, orgId: SPLITECO_ORG, name: group.name, type: "other", archivedAt: null, members: [] };
      splitecoGroups.set(id, g);
    }
    if (!linked.has(group.id)) {
      linked.add(group.id);
      db.prepare(
        `INSERT OR IGNORE INTO kitchen_spliteco_groups (org_id, slug, name, spliteco_org_id, spliteco_group_id, linked_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(group.id, group.slug, group.name, SPLITECO_ORG, id, subjectId, now(), now());
    }
    return g;
  }

  const policyWorker = fetcher(async (url, init) => {
    if (!url.endsWith("/v1/internal/policy/authorize")) {
      return Response.json({ error: { code: "not_found" } }, { status: 404 });
    }
    const request = JSON.parse(String(init.body)) as AuthorizationRequest;
    const decision = authorize(request);
    decisions.push({ request, allow: decision.allow });
    return Response.json({ data: decision, meta: { requestId: "req_policy", cursor: null } });
  });

  // identity-worker's people lookup (CP-9), from profiles the test fills with `profile`.
  const profiles = new Map<string, { displayName: string | null; email: string }>();
  const identityState = { calls: 0, fail: false };
  const identityWorker = fetcher(async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/v1/internal/spliteco/token" && init.method === "POST") {
      const { userId } = JSON.parse(String(init.body)) as { userId: string };
      if (disconnected.includes(userId)) return Response.json({ error: { code: "unauthenticated" } }, { status: 401 });
      return Response.json({ data: { accessToken: `tok_${userId}`, expiresAt: "2099-01-01T00:00:00.000Z" }, meta: { requestId: "r", cursor: null } });
    }
    if (path === "/v1/internal/spliteco/disconnect" && init.method === "POST") {
      const { userId } = JSON.parse(String(init.body)) as { userId: string };
      disconnected.push(userId);
      return Response.json({ data: { disconnected: true }, meta: { requestId: "r", cursor: null } });
    }
    if (path === "/v1/internal/spliteco/people" && init.method === "POST") {
      const q = JSON.parse(String(init.body)) as { userIds?: string[]; subs?: string[] };
      const people = [
        ...(q.userIds ?? []).map((userId) => ({ userId, sub: subOf(userId) })),
        ...(q.subs ?? []).filter((sub) => sub.startsWith("sub_")).map((sub) => ({ userId: sub.slice(4), sub })),
      ];
      return Response.json({ data: { people }, meta: { requestId: "r", cursor: null } });
    }
    if (!url.endsWith("/v1/internal/identity/users/lookup") || init.method !== "POST") {
      return Response.json({ error: { code: "not_found" } }, { status: 404 });
    }
    identityState.calls += 1;
    if (identityState.fail) return Response.json({ error: { code: "internal_error" } }, { status: 500 });
    const { subjectIds } = JSON.parse(String(init.body)) as UsersLookupRequest;
    const users = subjectIds.flatMap((subjectId) => {
      const p = profiles.get(subjectId);
      return p ? [{ subjectId, ...p }] : [];
    });
    return Response.json({ data: { users } satisfies UsersLookupResponse, meta: { requestId: "req_identity", cursor: null } });
  });

  // notifications-worker's enqueue route (CP-18): idempotency keys are unique per org.
  const notifications: RecordedNotification[] = [];
  const notificationsState = { fail: false };
  const notificationKeys = new Map<string, string>();
  const notificationsWorker = fetcher(async (url, init) => {
    if (new URL(url).pathname !== "/v1/notifications" || init.method !== "POST") {
      return Response.json({ error: { code: "not_found" } }, { status: 404 });
    }
    if (notificationsState.fail) return Response.json({ error: { code: "internal_error" } }, { status: 500 });
    const headers = new Headers(init.headers);
    const request = JSON.parse(String(init.body)) as EnqueueNotificationRequest;
    const key = request.idempotencyKey ? `${request.orgId}|${request.idempotencyKey}` : null;
    const prior = key ? notificationKeys.get(key) : undefined;
    const id = prior ?? `ntf_${randomUUID().replace(/-/g, "")}`;
    if (key && !prior) notificationKeys.set(key, id);
    notifications.push({ internalActor: headers.get("x-internal-actor"), request, replayed: prior !== undefined });
    return Response.json(
      { data: { notification: { id, status: "sent" } }, meta: { requestId: "req_notifications", cursor: null } },
      { status: prior ? 200 : 201 },
    );
  });

  const base: Record<string, unknown> = {
    ENVIRONMENT: "test",
    APP_URL: "https://cookpool.test",
    PLATFORM_DB: d1Over(db, { beforeBatch: () => pendingWrites.shift()?.(db) }),
    SPLITECO_API: splitecoWorker,
    SPLITECO_ISSUER: "https://spliteco.test",
    POLICY_WORKER: policyWorker,
    NOTIFICATIONS_WORKER: notificationsWorker,
    IDENTITY_WORKER: identityWorker,
  };
  for (const [key, value] of Object.entries(options.env ?? {})) {
    if (value === undefined) delete base[key];
    else base[key] = value;
  }
  const env = base as unknown as Env;

  return {
    db,
    env,
    decisions,
    get rosterCalls() {
      return rosterCalls;
    },
    get groupsCalls() {
      return groupsCalls;
    },
    get failGroups() {
      return state.failGroups;
    },
    set failGroups(value: boolean) {
      state.failGroups = value;
    },
    splitecoGroup(group) {
      return splitecoGroups.get(splitecoIdOf(group)) ?? null;
    },
    splitecoRequests,
    splitecoExpenses,
    get splitecoExpensesDown() {
      return state.expensesDown;
    },
    set splitecoExpensesDown(value: boolean) {
      state.expensesDown = value;
    },
    get splitecoDropNextAnswer() {
      return state.dropNextAnswer;
    },
    set splitecoDropNextAnswer(value: boolean) {
      state.dropNextAnswer = value;
    },
    get splitecoScan() {
      return sx7.scan;
    },
    set splitecoScan(value) {
      sx7.scan = value;
    },
    get splitecoPaymentHandles() {
      return paymentHandles;
    },
    set splitecoPaymentHandles(value) {
      paymentHandles = value;
    },
    get splitecoBalances() {
      return sx7.balances;
    },
    set splitecoBalances(value) {
      sx7.balances = value;
    },
    editInSpliteco(expenseId, by, change = "edit") {
      const e = splitecoExpenses.find((x) => x.id === expenseId);
      if (!e) throw new Error(`no expense ${expenseId}`);
      e.updatedAt = stamp();
      e.updatedBy = subOf(by);
      if (change === "delete") e.deletedAt = e.updatedAt;
      else e.description = `${e.description} (edited)`;
    },
    get splitecoUnauthorized() {
      return state.unauthorized;
    },
    set splitecoUnauthorized(value: boolean) {
      state.unauthorized = value;
    },
    disconnected,
    beforeNextBatch(write) {
      pendingWrites.push(write);
    },
    grant(subjectId, group, role: OrganizationRole) {
      const g = ensureLinked(group, subjectId);
      const sub = subOf(subjectId);
      // SplitEco has only admin and member: a viewer is a member now (SX-4).
      if (role === "billing_admin") {
        g.members = g.members.filter((x) => x.userId !== sub);
        return;
      }
      const splitecoRole = role === "owner" || role === "admin" ? "admin" : "member";
      const existing = g.members.find((x) => x.userId === sub);
      if (existing) existing.role = splitecoRole;
      else {
        g.members.push({
          id: `gmb_${subjectId}`, groupId: g.id, userId: sub, displayName: subjectId, email: null,
          avatarColor: "#000", role: splitecoRole, joinedAt: now(),
        });
      }
    },
    revoke(subjectId, group) {
      const g = splitecoGroups.get(splitecoIdOf(group));
      if (g) g.members = g.members.filter((x) => x.userId !== subOf(subjectId));
    },
    call(method, path, opts) {
      // The group's balances, read straight from the ledger rows (SX-2): the
      // worker no longer has a balances route, but the cooking flows still
      // post kitchen transactions, and these suites check what they post.
      const ledgerRead = method === "GET" ? path.match(BALANCES_RE) : null;
      if (ledgerRead) return Promise.resolve(ledgerBalances(db, ledgerRead[1]!));
      const headers = new Headers({ "x-request-id": "req_test", ...(opts.headers ?? {}) });
      if (opts.as !== null) {
        headers.set("x-actor-subject-id", opts.as);
        headers.set("x-actor-subject-type", "user");
      }
      let body: string | Uint8Array | undefined;
      if (opts.bytes !== undefined) body = opts.bytes;
      else {
        if (opts.rawBody !== undefined) body = opts.rawBody;
        else if (opts.body !== undefined) body = JSON.stringify(opts.body);
        if (body !== undefined) headers.set("content-type", "application/json");
      }
      const request = new Request(`https://kitchen.internal${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
      });
      return route(request, env, options.deps ?? {});
    },
    close() {
      if (closed) return;
      closed = true;
      db.close();
    },
    profile(subjectId, profile) {
      profiles.set(subjectId, profile);
    },
    get identityCalls() {
      return identityState.calls;
    },
    get failIdentity() {
      return identityState.fail;
    },
    set failIdentity(value: boolean) {
      identityState.fail = value;
    },
    notifications,
    get failNotifications() {
      return notificationsState.fail;
    },
    set failNotifications(value: boolean) {
      notificationsState.fail = value;
    },
  };
}

/** The `{ data, meta }` or `{ error }` envelope of a response. */
export interface Envelope<T> {
  data: T;
  meta: { requestId: string; cursor: string | null };
  error: { code: string; message: string; details: Record<string, unknown>; requestId: string };
}

const BALANCES_RE = /^\/v1\/organizations\/org_([0-9a-f]{32})\/kitchen\/balances$/;

/** Test-only: each member's balance in a group (paid − owed over every kitchen transaction), as the old route answered it. */
function ledgerBalances(db: DatabaseSync, hex: string): Response {
  const orgId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const rows = db
    .prepare(
      `SELECT s.subject_id AS subjectId, SUM(s.paid_minor - s.owed_minor) AS balanceMinor
         FROM kitchen_txn_splits s JOIN kitchen_txns t ON t.id = s.txn_id
        WHERE t.org_id = ? AND t.bucket = 'kitchen'
        GROUP BY s.subject_id ORDER BY s.subject_id`,
    )
    .all(orgId) as Array<{ subjectId: string; balanceMinor: number }>;
  const settings = db.prepare(`SELECT currency FROM kitchen_group_settings WHERE org_id = ?`).get(orgId) as { currency: string } | undefined;
  const data = { currency: settings?.currency ?? "INR", balances: rows.map((r) => ({ subjectId: r.subjectId, balanceMinor: Number(r.balanceMinor) })) };
  return new Response(JSON.stringify({ data, meta: { requestId: "req_test", cursor: null } }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

export async function envelope<T>(response: Response): Promise<Envelope<T>> {
  return (await response.json()) as Envelope<T>;
}

