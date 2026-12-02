export interface Env {
  PLATFORM_DB?: D1Database;
  MEMBERSHIP_WORKER?: Fetcher;
  POLICY_WORKER?: Fetcher;
  NOTIFICATIONS_WORKER?: Fetcher;
  ENVIRONMENT: string;
  // M0 / Solo profile switch. "true" auto-provisions one invisible personal
  // organization per user on first session (see ./solo-mode.ts); absent or any
  // other value keeps the baseline (no auto-org). Deploy-time var, not a secret.
  SOLO_MODE?: string;

  // --- Sign in with SplitEco (cookpool-on-spliteco SX-3) ---
  // The only way into Cookpool. Unset issuer, client id or secret: the
  // console shows the button disabled and `start` answers 400.

  /** SplitEco's issuer: its api-edge origin (discovery at /.well-known/openid-configuration). Plain var. */
  SPLITECO_ISSUER?: string;
  /**
   * SplitEco's api-edge (opensplit-api-edge-<env>) as a service binding: every
   * server-side call to SPLITECO_ISSUER goes through it, since Cloudflare blocks
   * same-account workers.dev fetches (1042). Unbound locally: plain fetch.
   */
  SPLITECO_API?: Fetcher;
  /** Cookpool's client id at SplitEco (an orun secret, so it needs no code change once registered). */
  SPLITECO_CLIENT_ID?: string;
  /** Cookpool's client secret at SplitEco (secret; client_secret_basic). */
  SPLITECO_CLIENT_SECRET?: string;
  /** 64 hex characters: the AES-256-GCM key the SplitEco tokens are stored under (secret). */
  SPLITECO_TOKEN_KEY?: string;

  /** HMAC signing secret for the stateless OAuth `state` token (secret). */
  OAUTH_STATE_SECRET?: string;
  /** Public api-edge origin fronting this worker; used to build the provider
   *  redirect_uri: {base}/v1/auth/oauth/spliteco/callback, registered at SplitEco. */
  OAUTH_REDIRECT_BASE_URL?: string;
  /** Comma-separated console origins allowed as post-login redirect targets. */
  OAUTH_ALLOWED_CONSOLE_ORIGINS?: string;

  /**
   * Comma-separated, exact origins a one-time handoff code may be made for
   * and exchanged from (cookpool-spliteco SE-4): the Spliteco app's host.
   * Locally any localhost origin is accepted too.
   */
  HANDOFF_ORIGINS?: string;
}
