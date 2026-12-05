/**
 * Where to send someone after they sign in (Cookpool CP-5).
 *
 * A page that needs a session (a group's page, say) sends the person to
 * `/login?next=<path>`; after sign-in they land back on that path. `next`
 * comes from the URL, so it is untrusted: only a path on this origin is
 * accepted, never an absolute or protocol-relative URL that would turn the
 * login page into an open redirect. Pure and dependency-free so it is
 * unit-testable.
 */

/** Where a signed-in person lands when there is no (valid) `next`. */
export const HOME_PATH = "/pantry";

// Resolution base for the same-origin check. `.invalid` can never resolve.
const BASE_ORIGIN = "https://next.invalid";

/**
 * The same-origin path `raw` names, or null when it is not one. Accepts
 * `/groups/flat-4b?x=1#y`; rejects `https://evil.example`, `//evil.example`,
 * `/\evil.example`, anything with control characters or backslashes, paths
 * that normalize to `//…`, and the sign-in pages themselves (a loop).
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//")) return null;
  // Browsers read `\` as `/` (so `/\evil.example` is protocol-relative), and
  // control characters are stripped before parsing: refuse both outright.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, BASE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== BASE_ORIGIN) return null;

  const path = `${url.pathname}${url.search}${url.hash}`;
  // `/..//evil.example` normalizes to `//evil.example`: protocol-relative again.
  if (path.startsWith("//")) return null;
  if (isAuthPath(url.pathname)) return null;
  return path;
}

function isAuthPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/")
  );
}

/** The post-sign-in destination: a safe `next`, else Home. */
export function postLoginDestination(rawNext: string | null | undefined): string {
  return safeNextPath(rawNext) ?? HOME_PATH;
}

/** The sign-in page's flag for "your session ended" (Cookpool SI-5): `?expired=1`. */
export const SIGNED_OUT_PARAM = "expired";

/**
 * The sign-in URL that returns to `path` afterwards. A path that is not safe,
 * or is the app root or Home (where sign-in lands anyway), gets no `next`.
 * `signedOut` (Cookpool SI-5) adds `expired=1`: the person had a session and
 * the API stopped accepting it, so the page says they were signed out.
 */
export function loginPathFor(
  path: string | null | undefined,
  opts: { signedOut?: boolean } = {},
): string {
  const next = safeNextPath(path);
  const params: string[] = [];
  if (next && next !== "/" && next !== HOME_PATH) params.push(`next=${encodeURIComponent(next)}`);
  if (opts.signedOut) params.push(`${SIGNED_OUT_PARAM}=1`);
  return params.length > 0 ? `/login?${params.join("&")}` : "/login";
}

/** The sign-in page's Name step for someone already signed in (Cookpool SI-6): `?step=name`. */
export const STEP_PARAM = "step";

/**
 * The Name step's URL, returning to `path` afterwards (`/login?step=name&next=…`):
 * where SplitEco's callback and the kitchen's once-only ask send someone whose
 * profile has no name. `next` follows the same rules as `loginPathFor`.
 */
export function nameStepPath(path: string | null | undefined): string {
  const next = safeNextPath(path);
  const params = [`${STEP_PARAM}=name`];
  if (next && next !== "/" && next !== HOME_PATH) params.push(`next=${encodeURIComponent(next)}`);
  return `/login?${params.join("&")}`;
}

/** Whether a query string asks for the Name step (`?step=name`). */
export function nameStepFrom(search: string): boolean {
  try {
    return new URLSearchParams(search).get(STEP_PARAM) === "name";
  } catch {
    return false;
  }
}

/** The `next` parameter of a query string (`?next=…`), unvalidated. */
export function nextParamFrom(search: string): string | null {
  try {
    return new URLSearchParams(search).get("next");
  } catch {
    return null;
  }
}

/** Whether a query string carries the signed-out flag (`?expired=1`). */
export function signedOutFrom(search: string): boolean {
  try {
    return new URLSearchParams(search).get(SIGNED_OUT_PARAM) === "1";
  } catch {
    return false;
  }
}
