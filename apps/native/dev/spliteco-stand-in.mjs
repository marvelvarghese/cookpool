// A small stand-in for SplitEco, for this machine only (see README.md).
//
// CookPool signs people in with SplitEco, and a kitchen's people, balances and
// bill reading are SplitEco's too. This answers the parts CookPool calls, so
// CookPool's own Workers run unchanged. It listens on 127.0.0.1 only, knows
// only the made-up people below, and keeps its state in .local/spliteco.json.
import { createHash, createHmac, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

export const PEOPLE = {
  nila: { name: "Nila Menon", upi: "nila@upi" },
  dev: { name: "Dev Iyer", upi: "dev@upi" },
  meera: { name: "Meera Nair", upi: "meera@upi" },
  asha: { name: "Asha Rao", upi: "asha@upi" },
  ben: { name: "Ben Thomas", upi: null },
  anu: { name: "Anu Joseph", upi: null },
};
const subOf = (key) => `se_${key}`;
const personOf = (sub) => Object.keys(PEOPLE).find((k) => subOf(k) === sub);
const emailOf = (key) => `${key}@example.com`;
const ORG = "org_standin";
const DAY = 86_400;

/** What "reading" any bill finds. */
const RECEIPT = {
  merchant: "Daily Fresh",
  currency: "INR",
  items: [
    { name: "Milk 500 ml", quantity: 2, unitCents: 3300, totalCents: 6600 },
    { name: "Tomato 500 g", quantity: 1, unitCents: 4500, totalCents: 4500 },
    { name: "Eggs", quantity: 12, unitCents: 800, totalCents: 9600 },
    { name: "Curry leaves", quantity: 1, unitCents: 1000, totalCents: 1000 },
    { name: "MLK PNR", quantity: 1, unitCents: 9500, totalCents: 9500 },
  ],
  taxCents: null, taxLabel: null, serviceCents: null, discountCents: -200, tipCents: null, totalCents: 31000,
};

const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const id = (prefix) => `${prefix}_${randomBytes(9).toString("hex")}`;

export function startStandIn({ dir, port, api, clientId, clientSecret }) {
  const issuer = `http://127.0.0.1:${port}`;
  const file = join(dir, "spliteco.json");
  const state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : newState();
  const save = () => writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  save();
  const publicJwk = createPublicKey(state.key).export({ format: "jwk" });
  const codes = new Map();
  let down = false;

  function newState() {
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    return { key: privateKey.export({ type: "pkcs8", format: "pem" }), tokenKey: randomBytes(32).toString("hex"), groups: {}, expenses: {}, answers: {}, sessions: {} };
  }

  // Tokens name the person and carry a signature, so none need storing.
  const mint = (kind, sub) => `standin_${kind}.${sub}.${createHmac("sha256", state.tokenKey).update(kind + sub).digest("base64url")}`;
  const read = (kind, token) => {
    const sub = token?.split(".")[1];
    return sub && token === mint(kind, sub) && personOf(sub) ? sub : null;
  };

  function idToken(sub, nonce) {
    const key = personOf(sub);
    const iat = Math.floor(Date.now() / 1000);
    const head = b64({ alg: "ES256", typ: "JWT", kid: "k1" });
    const body = b64({ iss: issuer, aud: clientId, sub, iat, exp: iat + 600, nonce, email: emailOf(key), email_verified: true, name: PEOPLE[key].name });
    return `${head}.${body}.${sign("sha256", Buffer.from(`${head}.${body}`), { key: state.key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  }

  /** A GET that waits out CookPool's limit of 10 sign-in calls a minute. */
  async function patient(url, headers = {}) {
    for (;;) {
      const r = await fetch(url, { headers, redirect: "manual" });
      if (r.status !== 429) return r;
      await new Promise((done) => setTimeout(done, 1000 * Number(r.headers.get("retry-after") ?? 6)));
    }
  }

  /** CookPool's real sign-in, start to callback, as `key`. Answers with CookPool's own session. */
  async function signIn(key) {
    const start = await patient(`${api}/v1/auth/oauth/spliteco/start?return_to=${encodeURIComponent("http://localhost:3000/")}`);
    const authorize = new URL(start.headers.get("location") ?? fail(502, `sign-in did not start (${start.status})`));
    if (authorize.origin !== issuer) fail(502, `sign-in could not start: ${authorize.hash.slice(1) || start.status}`);
    const cookie = start.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const back = await patient(approve(authorize.searchParams, key), { cookie });
    const answer = new URLSearchParams(new URL(back.headers.get("location") ?? fail(502, `sign-in failed (${back.status})`)).hash.slice(1));
    if (!answer.get("token")) fail(502, `sign-in failed: ${answer.get("error")}`);
    return { token: answer.get("token"), tokenType: "bearer", expiresAt: answer.get("expires_at") };
  }

  /** A saved session while CookPool still accepts it, else a new one. */
  async function session(key, fresh) {
    const saved = state.sessions[key];
    if (saved && !fresh) {
      const r = await fetch(`${api}/v1/auth/session`, { headers: { authorization: `Bearer ${saved.token}` } });
      if (r.ok || r.status === 429) return saved;
    }
    state.sessions[key] = await signIn(key);
    save();
    return state.sessions[key];
  }

  function approve(q, key) {
    if (q.get("client_id") !== clientId) fail(400, "unknown client");
    const to = new URL(q.get("redirect_uri"));
    if (to.origin !== api) fail(400, "unknown return address");
    const code = id("code");
    codes.set(code, { sub: subOf(key), nonce: q.get("nonce"), challenge: q.get("code_challenge"), redirect: to.href });
    to.searchParams.set("code", code);
    to.searchParams.set("state", q.get("state") ?? "");
    return to;
  }

  function token(form, authorization) {
    if (authorization !== `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`) return [401, { error: "invalid_client" }];
    let sub, nonce;
    if (form.get("grant_type") === "authorization_code") {
      const c = codes.get(form.get("code"));
      codes.delete(form.get("code"));
      const proof = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
      if (!c || c.challenge !== proof || c.redirect !== new URL(form.get("redirect_uri")).href) return [400, { error: "invalid_grant" }];
      ({ sub, nonce } = c);
    } else {
      sub = read("refresh", form.get("refresh_token"));
      if (!sub) return [400, { error: "invalid_grant" }];
    }
    const body = { access_token: mint("access", sub), refresh_token: mint("refresh", sub), token_type: "Bearer", expires_in: 90 * DAY, scope: "openid email profile splits.read splits.write splits.apps" };
    if (nonce !== undefined) body.id_token = idToken(sub, nonce);
    return [200, body];
  }

  // ── Groups and bills ─────────────────────────────────────────
  const mine = (sub, groupId) => {
    const g = state.groups[groupId];
    return g?.members.some((m) => m.userId === sub) ? g : fail(404, "Group not found");
  };
  const member = (key, role) => ({ userId: subOf(key), displayName: PEOPLE[key].name, email: emailOf(key), role, joinedAt: new Date().toISOString() });
  const live = (groupId) => Object.values(state.expenses).filter((e) => e.groupId === groupId && !e.deletedAt);

  function sharesOf(body) {
    return (body.participants ?? []).map((p) => ({ userId: p.userId, owedCents: (p.items ?? []).reduce((n, i) => n + i.amountCents, 0) }));
  }

  function balances(g) {
    const net = new Map(g.members.map((m) => [m.userId, new Map()]));
    const add = (who, currency, cents) => {
      if (!net.has(who)) net.set(who, new Map());
      net.get(who).set(currency, (net.get(who).get(currency) ?? 0) + cents);
    };
    for (const e of live(g.id)) {
      for (const p of e.payers) add(p.userId, e.currency, p.paidCents);
      for (const s of e.shares) add(s.userId, e.currency, -s.owedCents);
    }
    const transfers = [];
    for (const currency of new Set([...net.values()].flatMap((m) => [...m.keys()]))) {
      const left = [...net].map(([who, m]) => ({ who, cents: m.get(currency) ?? 0 }));
      for (;;) {
        left.sort((a, b) => a.cents - b.cents);
        const from = left[0], to = left.at(-1);
        const amountCents = Math.min(-from.cents, to.cents);
        if (!(amountCents > 0)) break;
        transfers.push({ fromUserId: from.who, toUserId: to.who, currency, amountCents });
        from.cents += amountCents;
        to.cents -= amountCents;
      }
    }
    const name = (who) => g.members.find((m) => m.userId === who)?.displayName ?? PEOPLE[personOf(who)]?.name ?? "";
    return { members: [...net].map(([userId, m]) => ({ userId, displayName: name(userId), balances: [...m].map(([currency, amountCents]) => ({ currency, amountCents })) })), transfers };
  }

  function splits(method, path, query, body, sub, idemKey) {
    const at = (re) => path.match(re)?.slice(1).map(decodeURIComponent);
    const now = new Date().toISOString();
    let m;
    if (path === "/groups") {
      if (method === "GET") return { groups: Object.values(state.groups).filter((g) => g.members.some((x) => x.userId === sub)) };
      const g = { id: id("grp"), orgId: ORG, name: body.name, type: "group", archivedAt: null, members: [member(personOf(sub), "admin")] };
      state.groups[g.id] = g;
      return { group: g };
    }
    if ((m = at(/^\/groups\/([^/]+)$/))) {
      const g = mine(sub, m[0]);
      if (method === "PATCH") g.name = body.name;
      return { group: g };
    }
    if ((m = at(/^\/groups\/([^/]+)\/balances$/))) return balances(mine(sub, m[0]));
    if ((m = at(/^\/groups\/([^/]+)\/members$/))) {
      const g = mine(sub, m[0]);
      const known = Object.keys(PEOPLE).find((k) => subOf(k) === body.userId || emailOf(k) === body.email);
      const added = known ? member(known, body.role ?? "member") : { userId: id("guest"), displayName: body.displayName, email: body.email ?? null, role: "member", joinedAt: now };
      if (g.members.some((x) => x.userId === added.userId)) fail(409, "Already in this group");
      g.members.push(added);
      return { group: g };
    }
    if ((m = at(/^\/groups\/([^/]+)\/members\/([^/]+)$/))) {
      const g = mine(sub, m[0]);
      const owes = balances(g).members.find((x) => x.userId === m[1])?.balances.some((b) => b.amountCents !== 0);
      if (owes) fail(409, "Settle up before leaving this group");
      g.members = g.members.filter((x) => x.userId !== m[1]);
      return { group: g };
    }
    if (path === "/payment-handles") {
      const seen = new Set(Object.values(state.groups).filter((g) => g.members.some((x) => x.userId === sub)).flatMap((g) => g.members.map((x) => x.userId)));
      return { handles: [...seen].flatMap((who) => (PEOPLE[personOf(who)]?.upi ? [{ userId: who, upiId: PEOPLE[personOf(who)].upi }] : [])) };
    }
    if (path === "/scan") return { scan: { kind: "receipt", receipt: { ...RECEIPT, date: now.slice(0, 10) } } };
    if (path === "/expenses" && method === "GET") return { expenses: (mine(sub, query.get("groupId")), live(query.get("groupId"))) };
    if (path === "/expenses") {
      mine(sub, body.groupId);
      const again = idemKey && state.answers[`${sub} ${idemKey}`];
      if (again) return { expense: state.expenses[again] };
      const e = { id: id("exp"), groupId: body.groupId, amountCents: body.amountCents, description: body.description, expenseDate: body.expenseDate, currency: body.currency, source: "cookpool", sourceRef: body.sourceRef, updatedAt: now, updatedBy: null, deletedAt: null, payers: body.payers, shares: sharesOf(body) };
      state.expenses[e.id] = e;
      if (idemKey) state.answers[`${sub} ${idemKey}`] = e.id;
      return { expense: e };
    }
    if ((m = at(/^\/expenses\/([^/]+)$/))) {
      const e = state.expenses[m[0]] ?? fail(404, "Expense not found");
      mine(sub, e.groupId);
      if (method === "PATCH") Object.assign(e, { amountCents: body.amountCents, description: body.description, expenseDate: body.expenseDate, currency: body.currency, payers: body.payers, shares: sharesOf(body) });
      if (method === "DELETE") e.deletedAt = now;
      if (method !== "GET") Object.assign(e, { updatedAt: now, updatedBy: sub });
      return { expense: e };
    }
    return fail(404, `Not in the stand-in: ${method} ${path}`);
  }

  async function answer(req, url, raw) {
    const q = url.searchParams;
    if (url.pathname === "/.well-known/openid-configuration") {
      return [200, { issuer, authorization_endpoint: `${issuer}/oauth/authorize`, token_endpoint: `${issuer}/oauth/token`, userinfo_endpoint: `${issuer}/oauth/userinfo`, jwks_uri: `${issuer}/oauth/jwks` }];
    }
    if (url.pathname === "/oauth/jwks") return [200, { keys: [{ ...publicJwk, kid: "k1", alg: "ES256", use: "sig" }] }];
    if (url.pathname === "/oauth/token") return token(new URLSearchParams(raw), req.headers.authorization);
    if (url.pathname === "/oauth/authorize") {
      if (q.has("person")) return [302, approve(q, person(q)).href];
      const links = Object.entries(PEOPLE).map(([k, p]) => `<p><a href="?${new URLSearchParams([...q, ["person", k]]).toString().replaceAll("&", "&amp;")}">${p.name}</a></p>`);
      return [200, `<!doctype html><meta name="viewport" content="width=device-width"><title>Test sign-in</title><h1>Sign in as</h1>${links.join("")}`];
    }
    if (url.pathname === "/dev/people") return [200, { people: Object.entries(PEOPLE).map(([key, p]) => ({ key, name: p.name })) }];
    if (url.pathname === "/dev/session") return [200, await session(person(q), q.get("fresh") === "1")];
    if (url.pathname === "/dev/groups" && req.method === "POST") {
      const { person: who, name, others } = JSON.parse(raw);
      const g = { id: id("grp"), orgId: ORG, name, type: "group", archivedAt: null, members: [member(who, "admin"), ...others.map((o) => member(o, "member"))] };
      state.groups[g.id] = g;
      save();
      return [200, { group: g }];
    }

    // Pretend SplitEco is unreachable, to see CookPool (and the app) without it.
    if (url.pathname === "/dev/down") return [200, { down: (down = q.get("on") === "1") }];
    if (down) fail(503, "SplitEco is unavailable");

    const sub = read("access", req.headers.authorization?.replace(/^Bearer /, "")) ?? fail(401, "Unknown token");
    if (url.pathname === "/oauth/userinfo") return [200, { sub, email: emailOf(personOf(sub)), name: PEOPLE[personOf(sub)].name }];
    if (url.pathname === "/v1/organizations") return [200, { data: { organizations: [{ id: ORG, slug: "home" }] } }];
    const rest = url.pathname.match(/^\/v1\/organizations\/[^/]+\/splits(\/.*)$/)?.[1] ?? fail(404, "Not found");
    const data = splits(req.method, rest, q, raw ? JSON.parse(raw) : {}, sub, req.headers["idempotency-key"]);
    if (req.method !== "GET") save();
    return [200, { data }];
  }

  const person = (q) => (Object.hasOwn(PEOPLE, q.get("person") ?? "") ? q.get("person") : fail(404, `person must be one of ${Object.keys(PEOPLE).join(", ")}`));

  const server = createServer(async (req, res) => {
    let status = 500, body = { error: { message: "The stand-in failed" } };
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      [status, body] = await answer(req, new URL(req.url, issuer), raw);
    } catch (e) {
      status = e.status ?? 500;
      body = { error: { message: e.message } };
    }
    if (status === 302) return res.writeHead(302, { location: body }).end();
    const html = typeof body === "string";
    res.writeHead(status, { "content-type": html ? "text/html; charset=utf-8" : "application/json", "cache-control": "no-store" });
    res.end(html ? body : JSON.stringify(body));
  });
  server.listen(port, "127.0.0.1");
  return server;
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
