import type { Env } from "../env.js";
import { splitecoFetcher } from "@saas/contracts/spliteco-fetch";
import { SPLITECO_PROVIDER_ID } from "@saas/contracts/auth";
import { errorResponse, validationError } from "../http.js";
import { buildStateCookie } from "../oauth/cookies.js";
import {
  STATE_TTL_MS,
  buildProviderRedirectUri,
  getStateSecret,
  isAllowedReturnTo, defaultConsoleOrigin,
  isLocalEnv,
} from "../oauth/config.js";
import { splitecoReady } from "../oauth/providers.js";
import { generateStateNonce, signState } from "../oauth/state.js";
import { buildAuthorizeUrl, discover, getSplitecoConfig, pkceChallenge, randomToken } from "../spliteco/oidc.js";

const START_RE = /^\/v1\/auth\/oauth\/([^/]+)\/start$/;

export interface HandleOAuthStartDeps {
  fetcher?: typeof fetch;
}

/**
 * GET /v1/auth/oauth/spliteco/start?return_to={consoleCallbackUrl}
 *
 * Begins Sign in with SplitEco (SX-3): validates the return target, mints a
 * signed `state` (carrying the OIDC nonce), a PKCE verifier, and the state
 * cookie `{nonce}.{verifier}`, then 302s the browser to SplitEco's
 * authorization endpoint with the S256 challenge.
 */
export async function handleOAuthStart(
  request: Request,
  env: Env,
  requestId: string,
  deps?: HandleOAuthStartDeps,
): Promise<Response> {
  const url = new URL(request.url);
  const providerId = START_RE.exec(url.pathname)?.[1];
  if (providerId !== SPLITECO_PROVIDER_ID) {
    return errorResponse("not_found", "Unknown OAuth provider", 404, requestId);
  }

  const cfg = getSplitecoConfig(env);
  const stateSecret = getStateSecret(env);
  const redirectUri = buildProviderRedirectUri(env, SPLITECO_PROVIDER_ID);
  if (!cfg || !stateSecret || !redirectUri || !splitecoReady(env)) {
    return errorResponse("unsupported", "Sign in with SplitEco is not configured", 400, requestId);
  }

  const returnTo = url.searchParams.get("return_to");
  if (!returnTo || !isAllowedReturnTo(returnTo, env)) {
    // A person's browser (most often an outdated copy of the app) lands back
    // on the console's callback with a readable error, not on raw JSON.
    const home = request.headers.get("sec-fetch-mode") === "navigate" ? defaultConsoleOrigin(env) : null;
    if (home) {
      return new Response(null, {
        status: 302,
        headers: { location: `${home}/auth/callback#error=app_outdated`, "cache-control": "no-store" },
      });
    }
    return validationError(requestId, { return_to: ["A valid, allow-listed return_to is required"] });
  }

  let discovery;
  try {
    discovery = await discover(cfg, deps?.fetcher ?? splitecoFetcher<typeof fetch>(env));
  } catch {
    // SplitEco is unreachable: back to the console, which says so.
    return new Response(null, {
      status: 302,
      headers: { location: `${returnTo}#error=provider_unavailable`, "cache-control": "no-store" },
    });
  }

  const nonce = generateStateNonce();
  const oidcNonce = randomToken();
  const verifier = randomToken();
  const state = await signState(
    { n: nonce, p: SPLITECO_PROVIDER_ID, r: returnTo, exp: Date.now() + STATE_TTL_MS, o: oidcNonce },
    stateSecret,
  );
  const authorizeUrl = buildAuthorizeUrl(discovery, {
    clientId: cfg.clientId,
    redirectUri,
    state,
    nonce: oidcNonce,
    codeChallenge: await pkceChallenge(verifier),
  });

  const headers = new Headers();
  headers.set("location", authorizeUrl);
  headers.set("cache-control", "no-store");
  headers.append(
    "set-cookie",
    buildStateCookie(`${nonce}.${verifier}`, { secure: !isLocalEnv(env), maxAgeSeconds: STATE_TTL_MS / 1000 }),
  );
  return new Response(null, { status: 302, headers });
}
