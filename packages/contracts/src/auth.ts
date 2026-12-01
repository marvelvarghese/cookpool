import type { DelegationActor } from "./delegations.js";

// Auth contract types for the identity-worker API surface.

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  /**
   * Slug of the org the user last worked in — a cross-device default-landing
   * hint. Optional: only the profile/session read populates it.
   */
  lastOrgSlug?: string | null;
}

/** A new Cookpool session: what the handoff exchange answers with. */
export interface LoginCompleteResponse {
  token: string;
  tokenType: "bearer";
  expiresAt: string;
  user: AuthUser;
}

export interface SessionResponse {
  session: {
    id: string;
    expiresAt: string;
    createdAt: string;
  };
  user: AuthUser;
}

export interface LogoutResponse {
  success: true;
}

// Actor context returned by bearer resolution.
// Backward-compatible: user-session flows return actorType "user";
// API-key flows return actorType "service_principal".
export interface ActorContext {
  actorType: "user" | "service_principal";
  actorId: string;
  orgId?: string;
  projectId?: string | null;
  displayName?: string | null;
  email?: string | null;
  /**
   * Present only for a delegated token (`sps_dlg_…`, cookpool-mcp MC-2): the
   * user acting through an assistant, within these scopes. api-edge enforces
   * them (./delegations.ts).
   */
  delegation?: DelegationActor;
}

// Extended session response with optional actor context.
// When `actor` is absent, the caller should infer actorType "user"
// from the existing `user` field for backward compatibility.
export interface BearerResolutionResponse {
  actor: ActorContext;
  session?: {
    id: string;
    expiresAt: string;
    createdAt: string;
  };
  user?: AuthUser;
}

// OAuth sign-in contracts.
//
// The `start` and `callback` routes are browser-redirect flows (not JSON
// endpoints), so they have no request/response body contract. The only JSON
// surface is the provider list, which lets the console render a sign-in button
// only for providers that are fully configured server-side.

/** Sign-in is SplitEco's (cookpool-on-spliteco SX-3): the one OAuth provider id. */
export const SPLITECO_PROVIDER_ID = "spliteco";

/**
 * The `#error=` reasons the SplitEco callback hands the console:
 * access_denied (or any error SplitEco sent), missing_code, exchange_failed,
 * id_token_invalid, email_required, provider_unavailable, oauth_failed,
 * server_error.
 */
export type SplitecoCallbackError =
  | "access_denied"
  | "missing_code"
  | "exchange_failed"
  | "id_token_invalid"
  | "email_required"
  | "provider_unavailable"
  | "oauth_failed"
  | "server_error";

export interface OAuthProviderInfo {
  /** Stable provider id used in the route path, e.g. "github". */
  id: string;
  /** Human-readable label for the sign-in button, e.g. "GitHub". */
  displayName: string;
}

export interface OAuthProvidersResponse {
  providers: OAuthProviderInfo[];
}

// Profile route contracts (self-scoped, user-session only)

export interface ProfileResponse {
  user: AuthUser;
}

export interface UpdateProfileRequest {
  /** Omit to leave unchanged (partial update). */
  displayName?: string | null;
  /** Omit to leave unchanged (partial update). */
  lastOrgSlug?: string | null;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: {
    requestId: string;
    cursor: string | null;
  };
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

// ── People by id (service-internal, Cookpool CP-9) ──────────────────
// POST /v1/internal/identity/users/lookup — for sibling workers over a service
// binding only (api-edge routes nothing under /v1/internal/). kitchen-worker
// names the people a group's members see. Ids that are malformed or unknown
// are left out of the answer; the caller decides what to show instead.

/** At most this many ids per lookup. */
export const USERS_LOOKUP_MAX = 100;

export interface UsersLookupRequest {
  /** Public user ids (`usr_…`), 1–USERS_LOOKUP_MAX; duplicates are read once. */
  subjectIds: string[];
}

export interface UserSummary {
  /** The id as it was asked for (`usr_…`). */
  subjectId: string;
  /** The name they set on their profile; null when they have not set one. */
  displayName: string | null;
  email: string;
}

export interface UsersLookupResponse {
  /** One per known id, in the order asked. */
  users: UserSummary[];
}

// ── One-time handoff into another app (cookpool-spliteco SE-4) ──────────
//
// "More in Spliteco" on Cookpool's Money tab opens Spliteco on its own host
// already signed in (risk SE-D). With a session, Cookpool asks for a code
// bound to the person and to the target app's origin; it lives 60 seconds
// and is used once. The target app exchanges it for its own session: the
// exchange must come from that exact origin (the browser's Origin header).

/** How long a handoff code lives, in seconds. */
export const HANDOFF_CODE_SECONDS = 60;

/** A handoff code as it travels: `hoc_` plus 43 base64url characters (32 random bytes). */
export const HANDOFF_CODE_RE = /^hoc_[A-Za-z0-9_-]{43}$/;

/** Why an exchange was refused (`details.reason`, on a 400 `bad_request`, or 401). */
export const HANDOFF_ERROR_REASONS = {
  /** 422: the target origin is not one this environment hands off to. */
  ORIGIN_NOT_ALLOWED: "origin_not_allowed",
  /** 401: no code with that value. */
  CODE_INVALID: "handoff_invalid",
  /** 401: the code is older than HANDOFF_CODE_SECONDS. */
  CODE_EXPIRED: "handoff_expired",
  /** 401: the code was already exchanged. */
  CODE_USED: "handoff_used",
  /** 401: the exchange came from another origin than the code was made for. */
  WRONG_ORIGIN: "handoff_wrong_origin",
} as const;

/** POST /v1/auth/handoff — a session only. */
export interface HandoffCreateRequest {
  /** The exact origin of the app it opens, e.g. https://cookpool-spliteco-web-stage.cookpool.workers.dev. */
  targetOrigin: string;
}

export interface HandoffCreateResponse {
  /** Shown this once. */
  code: string;
  targetOrigin: string;
  expiresAt: string;
}

/** POST /v1/auth/handoff/exchange — nobody signed in; from the target origin. Answers the sign-in session body. */
export interface HandoffExchangeRequest {
  code: string;
}

export type HandoffExchangeResponse = LoginCompleteResponse;
