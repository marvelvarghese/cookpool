// Sign in with SplitEco (cookpool-on-spliteco SX-3): start, the callback
// against a mocked SplitEco (good path, bad state, bad nonce, bad signature,
// wrong aud), the token helper's refresh, and what a 401 / invalid_grant does.

import type { Env } from "../../../apps/identity-worker/src/env";
import { handleOAuthStart } from "../../../apps/identity-worker/src/handlers/oauth-start";
import { handleOAuthCallback } from "../../../apps/identity-worker/src/handlers/oauth-callback";
import { handleOAuthProviders } from "../../../apps/identity-worker/src/handlers/oauth-providers";
import {
  handleInternalSplitecoDisconnect,
  handleInternalSplitecoPeople,
  handleInternalSplitecoToken,
} from "../../../apps/identity-worker/src/handlers/internal-spliteco";
import { createAuthService } from "../../../apps/identity-worker/src/services/auth";
import { signState } from "../../../apps/identity-worker/src/oauth/state";
import { resetSplitecoCaches } from "../../../apps/identity-worker/src/spliteco/oidc";
import { createEncryptionAdapter, openToken } from "../../../apps/identity-worker/src/spliteco/encryption";
import { getSplitecoAccessToken } from "../../../apps/identity-worker/src/spliteco/tokens";
import { userPublicId } from "../../../apps/identity-worker/src/ids";
import { createFakeRepository } from "./helpers/fake-repository";
import { CLIENT_ID, CLIENT_SECRET, ISSUER, TOKEN_KEY, createFakeLinks, createFakeSpliteco, type FakeSpliteco } from "./helpers/spliteco-fake";

const ENV: Env = {
  ENVIRONMENT: "local",
  SPLITECO_ISSUER: ISSUER,
  SPLITECO_CLIENT_ID: CLIENT_ID,
  SPLITECO_CLIENT_SECRET: CLIENT_SECRET,
  SPLITECO_TOKEN_KEY: TOKEN_KEY,
  OAUTH_STATE_SECRET: "state-secret-0123456789abcdef",
  OAUTH_REDIRECT_BASE_URL: "http://localhost:8787",
  OAUTH_ALLOWED_CONSOLE_ORIGINS: "http://localhost:3000",
};
const RETURN_TO = "http://localhost:3000/auth/callback";
const CALLBACK = "http://localhost:8787/v1/auth/oauth/spliteco/callback";
const T0 = new Date("2026-12-02T10:00:00.000Z");

interface World {
  now: Date;
  spliteco: FakeSpliteco;
  repo: ReturnType<typeof createFakeRepository>;
  links: ReturnType<typeof createFakeLinks>;
}

async function world(): Promise<World> {
  resetSplitecoCaches();
  const w = { now: T0 } as World;
  w.spliteco = await createFakeSpliteco(() => w.now);
  w.repo = createFakeRepository();
  w.links = createFakeLinks(w.repo);
  return w;
}

/** Run start; hand back SplitEco's authorize URL and the state cookie value. */
async function start(w: World): Promise<{ authorize: URL; cookie: string }> {
  const res = await handleOAuthStart(
    new Request(`http://localhost:8787/v1/auth/oauth/spliteco/start?return_to=${encodeURIComponent(RETURN_TO)}`),
    ENV,
    "req_start",
    { fetcher: w.spliteco.fetch },
  );
  expect(res.status).toBe(302);
  const cookie = /sp_oauth_state=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]!;
  const authorize = new URL(res.headers.get("location")!);
  // SplitEco echoes the request's nonce into the id token.
  w.spliteco.idTokenClaims = { nonce: authorize.searchParams.get("nonce") };
  return { authorize, cookie };
}

function callback(w: World, query: Record<string, string>, cookie: string | null): Promise<Response> {
  const url = new URL(CALLBACK);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const headers: Record<string, string> = cookie ? { cookie: `sp_oauth_state=${cookie}` } : {};
  return handleOAuthCallback(new Request(url.toString(), { headers }), ENV, "req_cb", {
    repo: w.repo,
    links: w.links,
    fetcher: w.spliteco.fetch,
    now: () => w.now,
  });
}

function fragmentOf(res: Response): URLSearchParams {
  const location = res.headers.get("location")!;
  expect(location.startsWith(`${RETURN_TO}#`)).toBe(true);
  return new URLSearchParams(location.slice(location.indexOf("#") + 1));
}

/** A full good sign-in; returns the Cookpool session token and the user's internal id. */
async function signIn(w: World): Promise<{ token: string; userId: string }> {
  const { authorize, cookie } = await start(w);
  const res = await callback(w, { code: "code_1", state: authorize.searchParams.get("state")! }, cookie);
  const token = fragmentOf(res).get("token");
  expect(token).toMatch(/^sps_ses_/);
  const userId = [...w.links._rows.keys()][0]!;
  return { token: token!, userId };
}

describe("Sign in with SplitEco: providers and start", () => {
  it("lists only SplitEco, and only when it is fully configured", async () => {
    const on = (await handleOAuthProviders(ENV, "r").json()) as { data: { providers: unknown[] } };
    expect(on.data.providers).toEqual([{ id: "spliteco", displayName: "SplitEco" }]);
    const off = (await handleOAuthProviders({ ...ENV, SPLITECO_TOKEN_KEY: "short" }, "r").json()) as { data: { providers: unknown[] } };
    expect(off.data.providers).toEqual([]);
  });

  it("redirects to SplitEco with code + PKCE S256, the nonce, the scopes, and keeps the verifier in the cookie", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    expect(`${authorize.origin}${authorize.pathname}`).toBe(`${ISSUER}/oauth/authorize`);
    const q = authorize.searchParams;
    expect(q.get("response_type")).toBe("code");
    expect(q.get("client_id")).toBe(CLIENT_ID);
    expect(q.get("redirect_uri")).toBe(CALLBACK);
    expect(q.get("scope")).toBe("openid email profile splits.read splits.write splits.apps");
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(q.get("nonce")).toBeTruthy();
    const verifier = cookie.split(".")[1]!;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const challenge = btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(q.get("code_challenge")).toBe(challenge);
    // The verifier never travels in the URL.
    expect(authorize.toString()).not.toContain(verifier);
  });

  it("refuses Google, GitHub and any other provider", async () => {
    for (const p of ["google", "github", "email"]) {
      const res = await handleOAuthStart(new Request(`http://localhost:8787/v1/auth/oauth/${p}/start?return_to=${RETURN_TO}`), ENV, "r");
      expect(res.status).toBe(404);
    }
  });
});

describe("Sign in with SplitEco: the callback", () => {
  it("good path: exchanges with the verifier and client_secret_basic, creates the user, stores tokens encrypted, signs in", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    const res = await callback(w, { code: "code_1", state: authorize.searchParams.get("state")! }, cookie);
    expect(res.status).toBe(302);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    const fragment = fragmentOf(res);
    expect(fragment.get("token")).toMatch(/^sps_ses_/);
    expect(fragment.get("token_type")).toBe("bearer");

    const exchange = w.spliteco.tokenRequests[0]!;
    expect(exchange.form.get("grant_type")).toBe("authorization_code");
    expect(exchange.form.get("code_verifier")).toBe(cookie.split(".")[1]);
    expect(exchange.form.get("redirect_uri")).toBe(CALLBACK);

    const [link] = [...w.links._rows.values()];
    expect(link!.splitecoSub).toBe("se_user_1");
    expect(link!.accessTokenEnc).not.toContain("sps_dlg_");
    expect(link!.refreshTokenEnc).not.toContain("sps_rft_");
    const cipher = (await createEncryptionAdapter(TOKEN_KEY))!;
    expect(await openToken(cipher, link!.accessTokenEnc)).toBe("sps_dlg_access_1");

    const user = w.repo._users.get(link!.userId)!;
    expect(user.email).toBe("anu@example.com");
    expect(user.displayName).toBe("Anu");

    const session = await createAuthService({ repo: w.repo, now: () => w.now }).getSession(fragment.get("token")!);
    expect("error" in session).toBe(false);
  });

  it("a second sign-in with the same sub is the same Cookpool user, with fresh tokens", async () => {
    const w = await world();
    const first = await signIn(w);
    await signIn(w);
    expect(w.links._rows.size).toBe(1);
    expect(w.repo._users.size).toBe(1);
    const cipher = (await createEncryptionAdapter(TOKEN_KEY))!;
    expect(await openToken(cipher, w.links._rows.get(first.userId)!.accessTokenEnc)).toBe("sps_dlg_access_2");
  });

  it("bad state: a forged state, or a cookie from another flow, is refused with 400 and no exchange", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    const forged = await signState({ n: "n", p: "spliteco", r: RETURN_TO, exp: Date.now() + 60_000, o: "x" }, "a-different-secret-0123456789");
    expect((await callback(w, { code: "c", state: forged }, cookie)).status).toBe(400);
    expect((await callback(w, { code: "c", state: authorize.searchParams.get("state")! }, "othernonce.verifier")).status).toBe(400);
    expect((await callback(w, { code: "c", state: authorize.searchParams.get("state")! }, null)).status).toBe(400);
    expect(w.spliteco.tokenRequests).toHaveLength(0);
    expect(w.repo._sessions.size).toBe(0);
  });

  it("bad nonce: an id token for another sign-in is refused", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    w.spliteco.idTokenClaims = { nonce: "someone-elses-nonce" };
    const res = await callback(w, { code: "c", state: authorize.searchParams.get("state")! }, cookie);
    expect(fragmentOf(res).get("error")).toBe("id_token_invalid");
    expect(w.repo._sessions.size).toBe(0);
    expect(w.links._rows.size).toBe(0);
  });

  it("bad signature: an id token signed with a key SplitEco does not publish is refused", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    w.spliteco.signWithStrangerKey = true;
    const res = await callback(w, { code: "c", state: authorize.searchParams.get("state")! }, cookie);
    expect(fragmentOf(res).get("error")).toBe("id_token_invalid");
    expect(w.repo._sessions.size).toBe(0);
  });

  it("wrong aud, wrong iss or expired: refused", async () => {
    for (const claims of [{ aud: "cli_someone_else" }, { iss: "https://evil.test" }, { exp: Math.floor(T0.getTime() / 1000) - 3600 }]) {
      const w = await world();
      const { authorize, cookie } = await start(w);
      // The good nonce, so only the claim under test is wrong.
      w.spliteco.idTokenClaims = { nonce: authorize.searchParams.get("nonce"), ...claims };
      const res = await callback(w, { code: "c", state: authorize.searchParams.get("state")! }, cookie);
      expect(fragmentOf(res).get("error")).toBe("id_token_invalid");
      expect(w.repo._sessions.size).toBe(0);
    }
  });

  it("passes SplitEco's own error (the person said no) back to the console", async () => {
    const w = await world();
    const { authorize, cookie } = await start(w);
    const res = await callback(w, { error: "access_denied", state: authorize.searchParams.get("state")! }, cookie);
    expect(fragmentOf(res).get("error")).toBe("access_denied");
  });
});

describe("SplitEco tokens: the helper other workers use", () => {
  async function helper(w: World, userId: string) {
    const cipher = (await createEncryptionAdapter(TOKEN_KEY))!;
    return getSplitecoAccessToken(
      {
        links: w.links,
        cipher,
        cfg: { issuer: ISSUER, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
        now: () => w.now,
        fetcher: w.spliteco.fetch,
      },
      userId,
    );
  }

  it("hands back the stored token while it is fresh, without calling SplitEco", async () => {
    const w = await world();
    const { userId } = await signIn(w);
    const before = w.spliteco.tokenRequests.length;
    expect(await helper(w, userId)).toMatchObject({ ok: true, accessToken: "sps_dlg_access_1" });
    expect(w.spliteco.tokenRequests.length).toBe(before);
  });

  it("refreshes near expiry and stores both rotated tokens", async () => {
    const w = await world();
    const { userId } = await signIn(w);
    w.now = new Date(T0.getTime() + 90 * 24 * 3600 * 1000 - 60_000);
    const r = await helper(w, userId);
    expect(r).toMatchObject({ ok: true, accessToken: "sps_dlg_access_2" });
    const refresh = w.spliteco.tokenRequests.at(-1)!;
    expect(refresh.form.get("grant_type")).toBe("refresh_token");
    expect(refresh.form.get("refresh_token")).toBe("sps_rft_1");
    const cipher = (await createEncryptionAdapter(TOKEN_KEY))!;
    expect(await openToken(cipher, w.links._rows.get(userId)!.refreshTokenEnc)).toBe("sps_rft_2");
  });

  it("invalid_grant on refresh: the tokens are forgotten and every Cookpool session ends", async () => {
    const w = await world();
    const { userId, token } = await signIn(w);
    w.now = new Date(T0.getTime() + 91 * 24 * 3600 * 1000);
    w.spliteco.refreshAnswer = { error: "invalid_grant", status: 400 };
    expect(await helper(w, userId)).toEqual({ ok: false, reason: "disconnected" });
    expect(w.links._rows.get(userId)!.accessTokenEnc).toBe("");
    const session = await createAuthService({ repo: w.repo, now: () => w.now }).getSession(token);
    expect(session).toMatchObject({ error: "unauthenticated" });
  });

  it("the internal token route answers 401 when SplitEco refuses, and a token when it does not", async () => {
    const w = await world();
    const { userId } = await signIn(w);
    const call = () =>
      handleInternalSplitecoToken(
        new Request("http://identity/v1/internal/spliteco/token", { method: "POST", body: JSON.stringify({ userId: userPublicId(userId) }) }),
        ENV,
        "r",
        { links: w.links, fetcher: w.spliteco.fetch, now: () => w.now },
      );
    const ok = (await (await call()).json()) as { data: { accessToken: string } };
    expect(ok.data.accessToken).toBe("sps_dlg_access_1");
    w.now = new Date(T0.getTime() + 91 * 24 * 3600 * 1000);
    w.spliteco.refreshAnswer = { error: "unauthorized", status: 401 };
    expect((await call()).status).toBe(401);
  });

  it("a 401 another worker saw (the disconnect route) ends the person's sessions", async () => {
    const w = await world();
    const { userId, token } = await signIn(w);
    const res = await handleInternalSplitecoDisconnect(
      new Request("http://identity/v1/internal/spliteco/disconnect", { method: "POST", body: JSON.stringify({ userId: userPublicId(userId) }) }),
      ENV,
      "r",
      { links: w.links, now: () => w.now },
    );
    expect(res.status).toBe(200);
    const session = await createAuthService({ repo: w.repo, now: () => w.now }).getSession(token);
    expect(session).toMatchObject({ error: "unauthenticated" });
  });
});

describe("SplitEco people: who is who, for kitchen-worker (SX-4)", () => {
  it("answers the (usr_…, sub) pairs for the user ids and subs it knows, and nothing for the rest", async () => {
    const w = await world();
    const { userId } = await signIn(w);
    const sub = w.links._rows.get(userId)!.splitecoSub;
    const call = (body: unknown) =>
      handleInternalSplitecoPeople(
        new Request("http://identity/v1/internal/spliteco/people", { method: "POST", body: JSON.stringify(body) }),
        ENV,
        "r",
        { links: w.links },
      );
    const res = await call({ userIds: [userPublicId(userId), "usr_00000000000000000000000000000000"], subs: [sub, "someone_else"] });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: unknown }).data).toEqual({ people: [{ userId: userPublicId(userId), sub }] });
    expect((await call({ userIds: "nope" })).status).toBe(422);
    expect((await call({ subs: Array.from({ length: 201 }, (_, i) => `s${i}`) })).status).toBe(422);
  });
});

describe("Sign in with SplitEco over the SPLITECO_API service binding (SX-3)", () => {
  // Deployed, Cloudflare blocks same-account workers.dev fetches (1042), so
  // with no injected fetcher every server-side call rides the binding — with
  // SPLITECO_ISSUER's full public URL, so SplitEco sees its own host and path.
  it("discovery, token, JWKS and userinfo all go through env.SPLITECO_API", async () => {
    const w = await world();
    const seen: string[] = [];
    const binding = {
      async fetch(req: Request): Promise<Response> {
        seen.push(`${req.method} ${req.url}`);
        const body = req.method === "GET" ? undefined : await req.text();
        return w.spliteco.fetch(req.url, { method: req.method, headers: req.headers, ...(body !== undefined ? { body } : {}) });
      },
    } as unknown as NonNullable<Env["SPLITECO_API"]>;
    const env: Env = { ...ENV, SPLITECO_API: binding };

    const startRes = await handleOAuthStart(
      new Request(`http://localhost:8787/v1/auth/oauth/spliteco/start?return_to=${encodeURIComponent(RETURN_TO)}`),
      env,
      "req_start",
    );
    expect(startRes.status).toBe(302);
    const cookie = /sp_oauth_state=([^;]+)/.exec(startRes.headers.get("set-cookie") ?? "")![1]!;
    const authorize = new URL(startRes.headers.get("location")!);
    // The browser still goes to the public issuer.
    expect(`${authorize.origin}${authorize.pathname}`).toBe(`${ISSUER}/oauth/authorize`);
    w.spliteco.idTokenClaims = { nonce: authorize.searchParams.get("nonce") };

    const url = new URL(CALLBACK);
    url.searchParams.set("code", "code_1");
    url.searchParams.set("state", authorize.searchParams.get("state")!);
    const res = await handleOAuthCallback(new Request(url.toString(), { headers: { cookie: `sp_oauth_state=${cookie}` } }), env, "req_cb", {
      repo: w.repo,
      links: w.links,
      now: () => w.now,
    });
    expect(fragmentOf(res).get("token")).toMatch(/^sps_ses_/);
    expect(seen).toContain(`GET ${ISSUER}/.well-known/openid-configuration`);
    expect(seen).toContain(`POST ${ISSUER}/oauth/token`);
    expect(seen).toContain(`GET ${ISSUER}/oauth/jwks`);
    expect(seen.every((s) => s.split(" ")[1]!.startsWith(`${ISSUER}/`))).toBe(true);
  });
});

describe("start with no usable return_to (SX-8)", () => {
  it("sends a browser back to the console's callback with app_outdated", async () => {
    const res = await handleOAuthStart(
      new Request("http://localhost:8787/v1/auth/oauth/spliteco/start", { headers: { "sec-fetch-mode": "navigate" } }),
      ENV,
      "r",
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://localhost:3000/auth/callback#error=app_outdated");
  });
  it("still answers 422 to a non-browser call or a foreign return_to from a script", async () => {
    const res = await handleOAuthStart(
      new Request(`http://localhost:8787/v1/auth/oauth/spliteco/start?return_to=${encodeURIComponent("https://evil.example/x")}`),
      ENV,
      "r",
    );
    expect(res.status).toBe(422);
  });
});
