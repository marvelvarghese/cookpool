// A mocked SplitEco (cookpool-on-spliteco SX-3): discovery, JWKS, the token
// endpoint and userinfo, behind an injectable fetch. It signs real ES256 id
// tokens with a key it makes, so the callback's verification runs for real.
// Also an in-memory SplitecoLinksRepository over the fake identity repo.

import type { SplitecoLink, SplitecoLinksRepository } from "@saas/db/identity";
import type { createFakeRepository } from "./fake-repository";

export const ISSUER = "https://spliteco.test";
export const CLIENT_ID = "cli_cookpool";
export const CLIENT_SECRET = "client-secret-xyz";
export const TOKEN_KEY = "ab".repeat(32);

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const b64urlJson = (v: unknown) => b64url(new TextEncoder().encode(JSON.stringify(v)));

export interface FakeSpliteco {
  fetch: typeof fetch;
  /** Claims the next authorization_code grant's id token carries (merged over the defaults). */
  idTokenClaims: Record<string, unknown>;
  /** Sign the next id token with a key SplitEco does not publish. */
  signWithStrangerKey: boolean;
  /** What the token endpoint answers for refresh_token grants: tokens, or an OAuth error. */
  refreshAnswer: { error: string; status: number } | null;
  /** Every token request's form and Authorization header. */
  tokenRequests: Array<{ form: URLSearchParams; authorization: string | null }>;
  /** How many access tokens it has minted. */
  minted: number;
  sign(claims: Record<string, unknown>, stranger?: boolean): Promise<string>;
}

async function makeKey() {
  return crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;
}

export async function createFakeSpliteco(now: () => Date): Promise<FakeSpliteco> {
  const key = await makeKey();
  const stranger = await makeKey();
  const publicJwk = (await crypto.subtle.exportKey("jwk", key.publicKey)) as JsonWebKey;
  const kid = "k1";

  const fake: FakeSpliteco = {
    idTokenClaims: {},
    signWithStrangerKey: false,
    refreshAnswer: null,
    tokenRequests: [],
    minted: 0,

    async sign(claims, useStranger = false) {
      const input = `${b64urlJson({ alg: "ES256", typ: "JWT", kid })}.${b64urlJson(claims)}`;
      const sig = await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        (useStranger ? stranger : key).privateKey,
        new TextEncoder().encode(input),
      );
      return `${input}.${b64url(new Uint8Array(sig))}`;
    },

    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

      if (url.pathname === "/.well-known/openid-configuration") {
        return json({
          issuer: ISSUER,
          authorization_endpoint: `${ISSUER}/oauth/authorize`,
          token_endpoint: `${ISSUER}/oauth/token`,
          userinfo_endpoint: `${ISSUER}/oauth/userinfo`,
          jwks_uri: `${ISSUER}/oauth/jwks`,
        });
      }
      if (url.pathname === "/oauth/jwks") {
        return json({ keys: [{ ...publicJwk, kid, alg: "ES256", use: "sig" }] });
      }
      if (url.pathname === "/oauth/token") {
        const form = new URLSearchParams(String(init?.body ?? ""));
        const headers = new Headers(init?.headers);
        fake.tokenRequests.push({ form, authorization: headers.get("authorization") });
        if (headers.get("authorization") !== `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`) {
          return json({ error: "invalid_client" }, 401);
        }
        if (form.get("grant_type") === "refresh_token" && fake.refreshAnswer) {
          return json({ error: fake.refreshAnswer.error }, fake.refreshAnswer.status);
        }
        fake.minted += 1;
        const body: Record<string, unknown> = {
          access_token: `sps_dlg_access_${fake.minted}`,
          refresh_token: `sps_rft_${fake.minted}`,
          token_type: "Bearer",
          expires_in: 90 * 24 * 3600,
          scope: "openid email profile splits.read splits.write splits.apps",
        };
        if (form.get("grant_type") === "authorization_code") {
          const iat = Math.floor(now().getTime() / 1000);
          body.id_token = await fake.sign(
            {
              iss: ISSUER,
              aud: CLIENT_ID,
              sub: "se_user_1",
              iat,
              exp: iat + 600,
              email: "anu@example.com",
              email_verified: true,
              name: "Anu",
              ...fake.idTokenClaims,
            },
            fake.signWithStrangerKey,
          );
        }
        return json(body);
      }
      if (url.pathname === "/oauth/userinfo") {
        return json({ sub: "se_user_1", email: "anu@example.com", name: "Anu" });
      }
      return json({ error: "not_found" }, 404);
    }) as typeof fetch,
  };
  return fake;
}

export function createFakeLinks(repo: ReturnType<typeof createFakeRepository>): SplitecoLinksRepository & {
  _rows: Map<string, SplitecoLink>;
} {
  const rows = new Map<string, SplitecoLink>();
  return {
    _rows: rows,
    async getBySub(sub) {
      return [...rows.values()].find((r) => r.splitecoSub === sub) ?? null;
    },
    async getByUserId(userId) {
      return rows.get(userId) ?? null;
    },
    async upsert(input) {
      const prior = rows.get(input.userId);
      if (prior && prior.splitecoSub !== input.splitecoSub) throw new Error("linked to another SplitEco account");
      if ([...rows.values()].some((r) => r.splitecoSub === input.splitecoSub && r.userId !== input.userId)) {
        throw new Error("sub taken");
      }
      const row: SplitecoLink = {
        userId: input.userId,
        splitecoSub: input.splitecoSub,
        accessTokenEnc: input.accessTokenEnc,
        refreshTokenEnc: input.refreshTokenEnc,
        accessExpiresAt: input.accessExpiresAt,
        scope: input.scope,
        createdAt: prior?.createdAt ?? input.now,
        updatedAt: input.now,
      };
      rows.set(input.userId, row);
      return row;
    },
    async rotate(userId, previousAccessEnc, next) {
      const row = rows.get(userId);
      if (!row || row.accessTokenEnc !== previousAccessEnc) return false;
      rows.set(userId, {
        ...row,
        accessTokenEnc: next.accessTokenEnc,
        refreshTokenEnc: next.refreshTokenEnc,
        accessExpiresAt: next.accessExpiresAt,
        scope: next.scope,
        updatedAt: next.now,
      });
      return true;
    },
    async disconnect(userId, now) {
      const row = rows.get(userId);
      if (row) rows.set(userId, { ...row, accessTokenEnc: "", refreshTokenEnc: null, accessExpiresAt: now, updatedAt: now });
      for (const s of repo._sessions.values()) if (s.userId === userId && s.revokedAt === null) s.revokedAt = now;
    },
    async pairs(query) {
      return [...rows.values()]
        .filter((r) => query.userIds?.includes(r.userId) || query.subs?.includes(r.splitecoSub))
        .map((r) => ({ userId: r.userId, splitecoSub: r.splitecoSub }));
    },
  };
}
