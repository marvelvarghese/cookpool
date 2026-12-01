-- 640_identity_spliteco_links: Cookpool signs in only with SplitEco.
--
-- Context: identity
-- Epic: cookpool-on-spliteco (SX-3, design §1) — the login page has one
--       button, Continue with SplitEco. api-edge runs the OIDC code + PKCE
--       flow through identity-worker, keys the Cookpool user on the id
--       token's `sub`, and keeps SplitEco's access and refresh tokens
--       server-side, encrypted (AES-256-GCM, key SPLITECO_TOKEN_KEY).
--
-- Design rules:
--   * One new table: one row per Cookpool user, unique on the SplitEco sub.
--     Token columns hold ciphertext envelopes only, never plaintext.
--   * Google sign-in, email codes and passkeys are deleted, so their tables
--     go: identity_passkey_challenges, identity_passkeys (510/520) and
--     identity_login_challenges (010/280). No data kept, no conversion.
--     identity_auth_identities stays (generic, unused by new sign-ins).
--   * IF EXISTS / IF NOT EXISTS everywhere, so a rerun is a no-op.

CREATE TABLE IF NOT EXISTS identity_spliteco_links (
  user_id              TEXT NOT NULL PRIMARY KEY REFERENCES identity_users(id),
  spliteco_sub         TEXT NOT NULL UNIQUE CHECK (length(spliteco_sub) BETWEEN 1 AND 255),
  access_token_enc     TEXT NOT NULL,
  refresh_token_enc    TEXT,
  access_expires_at    TEXT NOT NULL,
  scope                TEXT NOT NULL DEFAULT '',
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

DROP TABLE IF EXISTS identity_passkey_challenges;
DROP TABLE IF EXISTS identity_passkeys;
DROP TABLE IF EXISTS identity_login_challenges;
