import type { Env } from "./env.js";

// Links into SplitEco's web app (cookpool-on-spliteco SX-7): "Open in
// SplitEco" on a kitchen's balances and on a sent run's card.
//
// SplitEco's app opens a group at `/orgs/{orgSlug}/splits?group={groupId}`
// (its web-console-next deep link, the one its MCP's settle_up_link uses).
// It has no deep link to one expense, so a run opens its kitchen's group.
// `{orgSlug}` is the person's own SplitEco organization, the one Cookpool
// calls SplitEco through (a group in someone else's org resolves from there).
// Without the slug, `/orgs` sends them to their own splits.

/** SplitEco's web app origin, without a trailing slash; "" when unset. */
export function splitecoAppOrigin(env: Pick<Env, "SPLITECO_APP_URL">): string {
  return env.SPLITECO_APP_URL?.trim().replace(/\/+$/, "") ?? "";
}

/** Where a SplitEco group opens; null without SPLITECO_APP_URL. */
export function splitecoGroupUrl(env: Pick<Env, "SPLITECO_APP_URL">, orgSlug: string | null, groupId: string): string | null {
  const app = splitecoAppOrigin(env);
  if (!app) return null;
  if (!orgSlug) return `${app}/orgs`;
  return `${app}/orgs/${encodeURIComponent(orgSlug)}/splits?group=${encodeURIComponent(groupId)}`;
}
