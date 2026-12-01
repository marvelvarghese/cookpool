// SplitEco, as kitchen-worker calls it (cookpool-on-spliteco SX-4, design §2).
//
// A kitchen is a SplitEco group, so kitchen-worker reads and changes groups
// through SplitEco's API as the person it acts for:
//
//   1. their SplitEco access token from identity-worker
//      (POST /v1/internal/spliteco/token { userId } → { accessToken });
//   2. SplitEco under `{SPLITECO_ISSUER}/v1/organizations/{org}/splits/…` with
//      `Authorization: Bearer <token>`. `{org}` must be one the person is in
//      (SplitEco resolves a group in someone else's org from there), so every
//      call goes through the person's first organization (GET /v1/organizations).
//
// A 401 from SplitEco means the person disconnected Cookpool: the client
// tells identity-worker (POST /v1/internal/spliteco/disconnect), which ends
// their Cookpool sessions, and answers `disconnected`. Tokens and home orgs
// are cached for the request only.

import type { Env } from "./env.js";

export type SplitecoRole = "admin" | "member";

export interface SplitecoMember {
  /** SplitEco's user id: the `sub` Cookpool keys a person on. Placeholders are `frn_…`. */
  userId: string;
  displayName: string;
  email: string | null;
  role: SplitecoRole;
  joinedAt: string | null;
}

export interface SplitecoGroup {
  id: string;
  /** The SplitEco organization that owns the group. */
  orgId: string;
  name: string;
  type: string;
  archivedAt: string | null;
  members: SplitecoMember[];
}

export type SplitecoErrorKind =
  /** SplitEco answered 401, or identity says the link is gone: the person must sign in again. */
  | "disconnected"
  /** The person has no SplitEco link. */
  | "not_linked"
  | "not_found"
  | "forbidden"
  | "invalid"
  /** A precondition SplitEco enforces (e.g. a member with a balance cannot be removed). */
  | "conflict"
  | "unavailable";

export interface SplitecoError {
  kind: SplitecoErrorKind;
  message: string;
}

export type SplitecoResult<T> = { ok: true; value: T } | { ok: false; error: SplitecoError };

export interface AddSplitecoMember {
  /** A SplitEco user id (sub); omitted for someone added by name and email only. */
  userId?: string;
  displayName: string;
  email?: string;
  role?: SplitecoRole;
}

/** A SplitEco expense, as Cookpool reads it back (SX-6). */
export interface SplitecoExpense {
  id: string;
  groupId: string | null;
  amountCents: number;
  /** The partner app that posted it (`cookpool`), set by SplitEco from the token. */
  source: string | null;
  sourceRef: string | null;
  updatedAt: string;
  /** Who last changed it; null until it was first edited. */
  updatedBy: string | null;
  deletedAt: string | null;
}

/** An itemized expense as Cookpool posts it: finalized, so it counts in balances at once. */
export interface SplitecoExpenseBody {
  groupId: string;
  description: string;
  category: "food" | "groceries";
  currency: string;
  amountCents: number;
  splitMethod: "itemized";
  payers: Array<{ userId: string; paidCents: number }>;
  participants: Array<{ userId: string; items: Array<{ label: string; amountCents: number }> }>;
  expenseDate: string;
  notes: string | null;
  status: "finalized";
  sourceRef: string;
}

/** SplitEco as one Cookpool person. */
export interface SplitecoSession {
  /** POST …/expenses with an Idempotency-Key: a retry gets the first answer back. */
  createExpense(body: SplitecoExpenseBody, idempotencyKey: string): Promise<SplitecoResult<SplitecoExpense>>;
  /** GET …/expenses/{id}: a deleted one still reads, with `deletedAt`. */
  getExpense(expenseId: string): Promise<SplitecoResult<SplitecoExpense>>;
  updateExpense(expenseId: string, body: Omit<SplitecoExpenseBody, "groupId" | "status">, idempotencyKey: string): Promise<SplitecoResult<SplitecoExpense>>;
  deleteExpense(expenseId: string, idempotencyKey: string): Promise<SplitecoResult<SplitecoExpense>>;
  /** Cookpool's own expenses in a group (`?source=cookpool`). */
  listOwnExpenses(groupId: string): Promise<SplitecoResult<SplitecoExpense[]>>;
  /** Every group the person can see in SplitEco (personal spaces and archived groups left out). */
  listGroups(): Promise<SplitecoResult<SplitecoGroup[]>>;
  getGroup(groupId: string): Promise<SplitecoResult<SplitecoGroup>>;
  createGroup(name: string): Promise<SplitecoResult<SplitecoGroup>>;
  renameGroup(groupId: string, name: string): Promise<SplitecoResult<SplitecoGroup>>;
  addMember(groupId: string, member: AddSplitecoMember): Promise<SplitecoResult<SplitecoGroup>>;
  removeMember(groupId: string, splitecoUserId: string): Promise<SplitecoResult<SplitecoGroup>>;
}

export interface Spliteco {
  /** SplitEco as `userId` (`usr_…`). One token and one home-org read per person per request. */
  as(userId: string): SplitecoSession;
}

const fail = <T>(kind: SplitecoErrorKind, message: string): SplitecoResult<T> => ({ ok: false, error: { kind, message } });

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function parseMember(value: unknown): SplitecoMember | null {
  if (!isRecord(value) || typeof value.userId !== "string") return null;
  return {
    userId: value.userId,
    displayName: typeof value.displayName === "string" ? value.displayName : "",
    email: typeof value.email === "string" ? value.email : null,
    role: value.role === "admin" ? "admin" : "member",
    joinedAt: typeof value.joinedAt === "string" ? value.joinedAt : null,
  };
}

export function parseSplitecoExpense(value: unknown): SplitecoExpense | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const s = (v: unknown): string | null => (typeof v === "string" ? v : null);
  return {
    id: value.id,
    groupId: s(value.groupId),
    amountCents: typeof value.amountCents === "number" ? value.amountCents : 0,
    source: s(value.source),
    sourceRef: s(value.sourceRef),
    updatedAt: s(value.updatedAt) ?? "",
    updatedBy: s(value.updatedBy),
    deletedAt: s(value.deletedAt),
  };
}

/** The partner id SplitEco stamps on Cookpool's expenses. */
export const SPLITECO_SOURCE = "cookpool";

export function parseSplitecoGroup(value: unknown): SplitecoGroup | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string") return null;
  const members = Array.isArray(value.members) ? value.members.map(parseMember).filter((m): m is SplitecoMember => m !== null) : [];
  return {
    id: value.id,
    orgId: typeof value.orgId === "string" ? value.orgId : "",
    name: value.name,
    type: typeof value.type === "string" ? value.type : "other",
    archivedAt: typeof value.archivedAt === "string" ? value.archivedAt : null,
    members,
  };
}

function kindForStatus(status: number): SplitecoErrorKind {
  if (status === 401) return "disconnected";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 400 || status === 422) return "invalid";
  if (status === 409 || status === 412) return "conflict";
  return "unavailable";
}

async function readData(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body = (await response.json()) as { data?: unknown } | null;
    return isRecord(body?.data) ? body.data : null;
  } catch {
    return null;
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: unknown } } | null;
    return typeof body?.error?.message === "string" ? body.error.message : `SplitEco answered ${response.status}`;
  } catch {
    return `SplitEco answered ${response.status}`;
  }
}

export interface SplitecoDeps {
  /** SplitEco's HTTP client; tests replace it. */
  fetcher?: typeof fetch;
}

/** A SplitEco client for one request. Missing config or bindings answer `unavailable`. */
export function createSpliteco(env: Env, requestId: string, deps: SplitecoDeps = {}): Spliteco {
  const issuer = env.SPLITECO_ISSUER?.replace(/\/+$/, "") ?? "";
  const bound = env.SPLITECO;
  const http: typeof fetch =
    deps.fetcher ?? (bound ? (input, init) => bound.fetch(input as RequestInfo, init) : (input, init) => fetch(input, init));
  const tokens = new Map<string, Promise<SplitecoResult<string>>>();
  const homes = new Map<string, Promise<SplitecoResult<string>>>();

  async function fetchToken(userId: string): Promise<SplitecoResult<string>> {
    if (!env.IDENTITY_WORKER) return fail("unavailable", "Identity is not bound");
    let response: Response;
    try {
      response = await env.IDENTITY_WORKER.fetch("http://identity-worker/v1/internal/spliteco/token", {
        method: "POST",
        headers: { "content-type": "application/json", "x-request-id": requestId },
        body: JSON.stringify({ userId }),
      });
    } catch {
      return fail("unavailable", "Identity is not reachable");
    }
    if (response.status === 401) return fail("disconnected", "SplitEco disconnected Cookpool");
    if (response.status === 404) return fail("not_linked", "No SplitEco account for this person");
    if (!response.ok) return fail("unavailable", "Could not get a SplitEco token");
    const data = await readData(response);
    return typeof data?.accessToken === "string" ? { ok: true, value: data.accessToken } : fail("unavailable", "Bad token answer");
  }

  async function disconnect(userId: string): Promise<void> {
    tokens.set(userId, Promise.resolve(fail("disconnected", "SplitEco disconnected Cookpool")));
    try {
      await env.IDENTITY_WORKER?.fetch("http://identity-worker/v1/internal/spliteco/disconnect", {
        method: "POST",
        headers: { "content-type": "application/json", "x-request-id": requestId },
        body: JSON.stringify({ userId }),
      });
    } catch {
      // The next token read fails the same way; nothing more to do here.
    }
  }

  function session(userId: string): SplitecoSession {
    function token(): Promise<SplitecoResult<string>> {
      let pending = tokens.get(userId);
      if (!pending) {
        pending = fetchToken(userId);
        tokens.set(userId, pending);
      }
      return pending;
    }

    /** One SplitEco call; the `data` object on success. */
    async function call(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<SplitecoResult<Record<string, unknown>>> {
      if (!issuer) return fail("unavailable", "SplitEco is not configured");
      const t = await token();
      if (!t.ok) return t;
      let response: Response;
      try {
        response = await http(`${issuer}${path}`, {
          method,
          headers: {
            authorization: `Bearer ${t.value}`,
            accept: "application/json",
            "x-request-id": requestId,
            ...(body !== undefined ? { "content-type": "application/json" } : {}),
            ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
      } catch {
        return fail("unavailable", "SplitEco is not reachable");
      }
      if (response.status === 401) {
        await disconnect(userId);
        return fail("disconnected", "SplitEco disconnected Cookpool");
      }
      if (!response.ok) return fail(kindForStatus(response.status), await readErrorMessage(response));
      const data = await readData(response);
      return data ? { ok: true, value: data } : fail("unavailable", "Bad SplitEco answer");
    }

    function home(): Promise<SplitecoResult<string>> {
      let pending = homes.get(userId);
      if (!pending) {
        pending = (async (): Promise<SplitecoResult<string>> => {
          const r = await call("GET", "/v1/organizations");
          if (!r.ok) return r;
          const orgs = Array.isArray(r.value.organizations) ? r.value.organizations : [];
          const first = orgs.find((o): o is { id: string } => isRecord(o) && typeof o.id === "string");
          return first ? { ok: true, value: first.id } : fail("not_found", "No SplitEco organization");
        })();
        homes.set(userId, pending);
      }
      return pending;
    }

    async function splits(method: string, rest: string, body?: unknown, idempotencyKey?: string): Promise<SplitecoResult<Record<string, unknown>>> {
      const org = await home();
      if (!org.ok) return org;
      return call(method, `/v1/organizations/${encodeURIComponent(org.value)}/splits${rest}`, body, idempotencyKey);
    }

    async function expenseCall(method: string, rest: string, body?: unknown, key?: string): Promise<SplitecoResult<SplitecoExpense>> {
      const r = await splits(method, rest, body, key);
      if (!r.ok) return r;
      const expense = parseSplitecoExpense(r.value.expense);
      return expense ? { ok: true, value: expense } : fail("unavailable", "Bad SplitEco expense");
    }
    const e = (id: string) => `/expenses/${encodeURIComponent(id)}`;

    async function groupCall(method: string, rest: string, body?: unknown): Promise<SplitecoResult<SplitecoGroup>> {
      const r = await splits(method, rest, body);
      if (!r.ok) return r;
      const group = parseSplitecoGroup(r.value.group);
      return group ? { ok: true, value: group } : fail("unavailable", "Bad SplitEco group");
    }

    const g = (id: string) => `/groups/${encodeURIComponent(id)}`;

    return {
      async listGroups() {
        const r = await splits("GET", "/groups");
        if (!r.ok) return r;
        const raw = Array.isArray(r.value.groups) ? r.value.groups : [];
        const groups = raw
          .map(parseSplitecoGroup)
          .filter((x): x is SplitecoGroup => x !== null && x.archivedAt === null && x.type !== "personal");
        return { ok: true, value: groups };
      },
      getGroup: (id) => groupCall("GET", g(id)),
      createGroup: (name) => groupCall("POST", "/groups", { name }),
      renameGroup: (id, name) => groupCall("PATCH", g(id), { name }),
      addMember: (id, member) => groupCall("POST", `${g(id)}/members`, member),
      removeMember: (id, member) => groupCall("DELETE", `${g(id)}/members/${encodeURIComponent(member)}`),
      createExpense: (body, key) => expenseCall("POST", "/expenses", body, key),
      getExpense: (id) => expenseCall("GET", e(id)),
      updateExpense: (id, body, key) => expenseCall("PATCH", e(id), body, key),
      deleteExpense: (id, key) => expenseCall("DELETE", e(id), undefined, key),
      async listOwnExpenses(groupId) {
        const r = await splits("GET", `/expenses?groupId=${encodeURIComponent(groupId)}&source=${SPLITECO_SOURCE}&limit=200`);
        if (!r.ok) return r;
        const raw = Array.isArray(r.value.expenses) ? r.value.expenses : [];
        return { ok: true, value: raw.map(parseSplitecoExpense).filter((x): x is SplitecoExpense => x !== null) };
      },
    };
  }

  const sessions = new Map<string, SplitecoSession>();
  return {
    as(userId) {
      let s = sessions.get(userId);
      if (!s) {
        s = session(userId);
        sessions.set(userId, s);
      }
      return s;
    },
  };
}
