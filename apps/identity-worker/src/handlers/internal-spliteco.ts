// SplitEco tokens for sibling workers (cookpool-on-spliteco SX-3).
//
//   POST /v1/internal/spliteco/token        { userId: "usr_…" }
//     → { accessToken, expiresAt }   a valid SplitEco access token, refreshed when needed
//     → 401 unauthenticated          SplitEco refused the grant: the person's sessions ended
//     → 404 not_found                the person has no SplitEco link
//   POST /v1/internal/spliteco/disconnect   { userId: "usr_…" }
//     → { disconnected: true }       a worker saw SplitEco answer 401 with this
//                                    person's token: forget it, end their sessions
//
// Service-internal: reached over a service binding only. api-edge routes
// nothing under /v1/internal/.

import type { Env } from "../env.js";
import type { SplitecoLinksRepository } from "@saas/db/identity";
import { createSqlExecutor } from "@saas/db/d1";
import { createSplitecoLinksRepository } from "@saas/db/identity";
import { errorResponse, successResponse, validationError } from "../http.js";
import { parseUserPublicId } from "../ids.js";
import { createEncryptionAdapter } from "../spliteco/encryption.js";
import { getSplitecoConfig } from "../spliteco/oidc.js";
import { disconnectSpliteco, getSplitecoAccessToken } from "../spliteco/tokens.js";

export interface InternalSplitecoDeps {
  links?: SplitecoLinksRepository;
  fetcher?: typeof fetch;
  now?: () => Date;
}

async function readUserId(request: Request): Promise<string | null> {
  try {
    const body = (await request.json()) as { userId?: unknown };
    return typeof body?.userId === "string" ? parseUserPublicId(body.userId) : null;
  } catch {
    return null;
  }
}

async function withLinks<T>(env: Env, deps: InternalSplitecoDeps | undefined, run: (links: SplitecoLinksRepository) => Promise<T>): Promise<T | null> {
  if (deps?.links) return run(deps.links);
  if (!env.PLATFORM_DB) return null;
  const executor = createSqlExecutor(env.PLATFORM_DB);
  try {
    return await run(createSplitecoLinksRepository(executor));
  } finally {
    await executor.dispose();
  }
}

export async function handleInternalSplitecoToken(
  request: Request,
  env: Env,
  requestId: string,
  deps?: InternalSplitecoDeps,
): Promise<Response> {
  const userId = await readUserId(request);
  if (!userId) return validationError(requestId, { userId: ["Must be a user id (usr_…)"] });
  const cfg = getSplitecoConfig(env);
  const cipher = await createEncryptionAdapter(env.SPLITECO_TOKEN_KEY);
  if (!cfg || !cipher) return errorResponse("unsupported", "Sign in with SplitEco is not configured", 503, requestId);

  const result = await withLinks(env, deps, (links) =>
    getSplitecoAccessToken({ links, cipher, cfg, now: deps?.now ?? (() => new Date()), fetcher: deps?.fetcher }, userId),
  );
  if (!result) return errorResponse("internal_error", "Service unavailable", 503, requestId);
  if (result.ok) {
    return successResponse({ accessToken: result.accessToken, expiresAt: result.expiresAt.toISOString() }, requestId, 200);
  }
  if (result.reason === "not_linked") return errorResponse("not_found", "No SplitEco link for this user", 404, requestId);
  if (result.reason === "disconnected") {
    return errorResponse("unauthenticated", "SplitEco disconnected Cookpool; the sessions have ended", 401, requestId);
  }
  return errorResponse("internal_error", "SplitEco is not reachable", 503, requestId);
}

export async function handleInternalSplitecoDisconnect(
  request: Request,
  env: Env,
  requestId: string,
  deps?: InternalSplitecoDeps,
): Promise<Response> {
  const userId = await readUserId(request);
  if (!userId) return validationError(requestId, { userId: ["Must be a user id (usr_…)"] });
  const done = await withLinks(env, deps, async (links) => {
    await disconnectSpliteco({ links, now: deps?.now ?? (() => new Date()) }, userId);
    return true;
  });
  if (!done) return errorResponse("internal_error", "Service unavailable", 503, requestId);
  return successResponse({ disconnected: true }, requestId, 200);
}
