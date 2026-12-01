// The one sign-in provider (cookpool-on-spliteco SX-3): SplitEco.

import type { OAuthProviderInfo } from "@saas/contracts/auth";
import { SPLITECO_PROVIDER_ID } from "@saas/contracts/auth";
import type { Env } from "../env.js";
import { getRedirectBaseOrigin, getStateSecret } from "./config.js";
import { getSplitecoConfig } from "../spliteco/oidc.js";

/** Is the shared OAuth runtime config (state secret + redirect base) present? */
export function oauthRuntimeReady(env: Env): boolean {
  return getStateSecret(env) !== null && getRedirectBaseOrigin(env) !== null;
}

/** Can a person sign in with SplitEco here? Client config, token key and runtime config all set. */
export function splitecoReady(env: Env): boolean {
  return oauthRuntimeReady(env) && getSplitecoConfig(env) !== null && /^[0-9a-fA-F]{64}$/.test(env.SPLITECO_TOKEN_KEY ?? "");
}

/** The providers the console renders a button for: SplitEco, when it is fully wired. */
export function listEnabledProviderInfos(env: Env): OAuthProviderInfo[] {
  return splitecoReady(env) ? [{ id: SPLITECO_PROVIDER_ID, displayName: "SplitEco" }] : [];
}
