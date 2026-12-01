import type { Env } from "./env.js";
import { handleHealth } from "./handlers/health.js";
import { handleSession } from "./handlers/session.js";
import { handleResolveBearer } from "./handlers/resolve-bearer.js";
import { handleLogout } from "./handlers/logout.js";
import { handleSecurityEvents } from "./handlers/security-events.js";
import { handleProfile } from "./handlers/profile.js";
import { handleOAuthProviders } from "./handlers/oauth-providers.js";
import { handleOAuthStart } from "./handlers/oauth-start.js";
import { handleOAuthCallback } from "./handlers/oauth-callback.js";
import { handleCreateApiKey, handleListApiKeys, handleRevokeApiKey } from "./handlers/api-key-admin.js";
import { handleInternalUsersLookup } from "./handlers/internal-users-lookup.js";
import {
  handleCreateDelegation,
  handleInternalRefreshDelegation,
  handleListDelegations,
  handleRevokeDelegation,
  handleUpdateDelegation,
} from "./handlers/delegations.js";
import { handleInternalSplitecoDisconnect, handleInternalSplitecoPeople, handleInternalSplitecoToken } from "./handlers/internal-spliteco.js";
import { handleCreateHandoff, handleExchangeHandoff } from "./handlers/handoff.js";
import { errorResponse, notFound, methodNotAllowed } from "./http.js";

const ORG_API_KEYS_RE = /^\/v1\/organizations\/[^/]+\/api-keys$/;
const ORG_API_KEY_ID_RE = /^\/v1\/organizations\/[^/]+\/api-keys\/[^/]+$/;
const OAUTH_START_RE = /^\/v1\/auth\/oauth\/[^/]+\/start$/;
const OAUTH_CALLBACK_RE = /^\/v1\/auth\/oauth\/[^/]+\/callback$/;
const DELEGATION_ID_RE = /^\/v1\/auth\/delegations\/[^/]+$/;
import { generateRequestId } from "./ids.js";

const REQUEST_ID_RE = /^[\w-]{1,128}$/;

function resolveRequestId(request: Request): string {
  const header = request.headers.get("x-request-id");
  if (header && REQUEST_ID_RE.test(header)) return header;
  return generateRequestId();
}

export async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const requestId = resolveRequestId(request);

  try {
    if (url.pathname === "/health" && request.method === "GET") {
      return handleHealth(env, requestId);
    }

    if (url.pathname === "/v1/auth/session") {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleSession(request, env, requestId);
    }

    if (url.pathname === "/v1/auth/resolve") {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleResolveBearer(request, env, requestId);
    }

    if (url.pathname === "/v1/auth/logout") {
      if (request.method !== "POST") return methodNotAllowed(requestId);
      return handleLogout(request, env, requestId);
    }

    if (url.pathname === "/v1/auth/security-events") {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleSecurityEvents(request, env, requestId);
    }

    if (url.pathname === "/v1/auth/profile") {
      if (request.method !== "GET" && request.method !== "PATCH") return methodNotAllowed(requestId);
      return handleProfile(request, env, requestId);
    }

    // Sign in with SplitEco (SX-3; pre-organization, identity-owned). Browser-redirect flow.
    if (url.pathname === "/v1/auth/oauth/providers") {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleOAuthProviders(env, requestId);
    }

    if (OAUTH_START_RE.test(url.pathname)) {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleOAuthStart(request, env, requestId);
    }

    if (OAUTH_CALLBACK_RE.test(url.pathname)) {
      if (request.method !== "GET") return methodNotAllowed(requestId);
      return handleOAuthCallback(request, env, requestId);
    }

    // One-time handoff into another app (cookpool-spliteco SE-4): make one
    // with a session; exchange one from the app it was made for.
    if (url.pathname === "/v1/auth/handoff") {
      if (request.method !== "POST") return methodNotAllowed(requestId);
      return handleCreateHandoff(request, env, requestId);
    }

    if (url.pathname === "/v1/auth/handoff/exchange") {
      if (request.method !== "POST") return methodNotAllowed(requestId);
      return handleExchangeHandoff(request, env, requestId);
    }

    // Delegated tokens for assistants (cookpool-mcp MC-2): a session only.
    if (url.pathname === "/v1/auth/delegations") {
      if (request.method === "POST") return handleCreateDelegation(request, env, requestId);
      if (request.method === "GET") return handleListDelegations(request, env, requestId);
      return methodNotAllowed(requestId);
    }

    if (DELEGATION_ID_RE.test(url.pathname)) {
      if (request.method === "DELETE") return handleRevokeDelegation(request, env, requestId);
      // Look only / Add & edit (cookpool-spliteco SE-6).
      if (request.method === "PATCH") return handleUpdateDelegation(request, env, requestId);
      return methodNotAllowed(requestId);
    }

    // API-key admin routes (forwarded from api-edge)
    if (ORG_API_KEYS_RE.test(url.pathname)) {
      if (request.method === "POST") return handleCreateApiKey(request, env, requestId);
      if (request.method === "GET") return handleListApiKeys(request, env, requestId);
      return methodNotAllowed(requestId);
    }

    if (ORG_API_KEY_ID_RE.test(url.pathname)) {
      if (request.method === "DELETE") return handleRevokeApiKey(request, env, requestId);
      return methodNotAllowed(requestId);
    }

    // Internal: people by id (Cookpool CP-9) — kitchen-worker names a group's
    // members. Service-binding only: api-edge does not route /v1/internal/.
    if (url.pathname === "/v1/internal/identity/users/lookup") {
      if (request.method !== "POST") return methodNotAllowed(requestId);
      return handleInternalUsersLookup(request, env, requestId);
    }

    // Internal: mcp-worker rotates a delegated token (MC-2). Service-binding
    // only, and the caller names itself (handlers/delegations.ts); the 404
    // comes before the method is looked at.
    if (url.pathname === "/v1/internal/delegations/refresh") {
      if (request.method !== "POST") return notFound(requestId, url.pathname);
      return handleInternalRefreshDelegation(request, env, requestId);
    }

    // Internal: SplitEco tokens for sibling workers (SX-3). Service-binding only.
    if (url.pathname === "/v1/internal/spliteco/token") {
      if (request.method !== "POST") return notFound(requestId, url.pathname);
      return handleInternalSplitecoToken(request, env, requestId);
    }

    if (url.pathname === "/v1/internal/spliteco/people") {
      if (request.method !== "POST") return notFound(requestId, url.pathname);
      return handleInternalSplitecoPeople(request, env, requestId);
    }

    if (url.pathname === "/v1/internal/spliteco/disconnect") {
      if (request.method !== "POST") return notFound(requestId, url.pathname);
      return handleInternalSplitecoDisconnect(request, env, requestId);
    }

    return notFound(requestId, url.pathname);
  } catch {
    return errorResponse("internal_error", "An unexpected error occurred", 500, requestId);
  }
}
