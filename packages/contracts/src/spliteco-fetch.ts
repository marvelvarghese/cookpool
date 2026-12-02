// Server-to-server calls to SplitEco (cookpool-on-spliteco SX-3).
//
// SplitEco's Workers live on the same Cloudflare account as Cookpool's, and
// Cloudflare refuses a Worker's fetch of another same-account Worker's
// workers.dev URL (error 1042). So a deployed Worker reaches SplitEco through
// its SPLITECO_API service binding (script opensplit-api-edge-<env>). The
// request keeps its full URL — SPLITECO_ISSUER's origin and the real path — so
// SplitEco routes and builds its answers exactly as for a public caller.
// SPLITECO_ISSUER itself is unchanged: it is still the public origin browsers
// are redirected to and the id token's `iss`.
//
// Unbound (local dev, tests without a fake binding): plain global fetch.

// This package compiles without DOM or Workers types, so the runtime globals
// it uses are declared locally (module-scoped; they resolve to the real ones).
declare const Request: new (input: unknown, init?: unknown) => unknown;
declare function fetch(input: unknown, init?: unknown): Promise<unknown>;

/** The part of a Cloudflare service binding (`Fetcher`) this helper uses. */
export interface SplitecoBinding {
  fetch(request: never): Promise<unknown>;
}

export interface SplitecoFetchEnv {
  SPLITECO_API?: SplitecoBinding | undefined;
}

/**
 * One call to SplitEco: over the SPLITECO_API binding when bound (as one
 * Request carrying the full URL), else global fetch. `R` is the caller's
 * Response type.
 */
export function splitecoFetch<R = unknown>(env: SplitecoFetchEnv, input: unknown, init?: unknown): Promise<R> {
  const bound = env.SPLITECO_API;
  if (bound) return bound.fetch(new Request(input, init) as never) as Promise<R>;
  return fetch(input, init) as Promise<R>;
}

/**
 * A `fetch`-shaped SplitEco client for code that takes an injectable fetcher:
 * `splitecoFetcher<typeof fetch>(env)`.
 */
export function splitecoFetcher<F extends (input: never, init?: never) => Promise<unknown>>(env: SplitecoFetchEnv): F {
  return ((input: unknown, init?: unknown) => splitecoFetch(env, input, init)) as unknown as F;
}
