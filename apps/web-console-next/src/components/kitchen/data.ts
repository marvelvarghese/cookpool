"use client";

import { useIsFetching, type QueryClient } from "@tanstack/react-query";
import type { PublicOrganization } from "@saas/contracts/membership";
import type { AuthUser } from "@saas/contracts/auth";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useApiQuery, qk, type AsyncState } from "@/lib/query";
import { NAME_READS } from "./you";

/**
 * Cookpool's shared reads (CP-5). Both use the admin console's cache keys and
 * shapes (`qk.orgs()`, `qk.profile()`), so the two apps share one cache entry.
 */

/** The person's groups (organizations), plus whether a refetch is running. */
/** Your groups (`qk.orgs()`); the tab warm-up (warm-tabs.ts) reads it the same way. */
type Client = ReturnType<typeof useSession>["client"];

export function loadGroups(client: Client) {
  // A kitchen is a SplitEco group (SX-4): the list is the caller's SplitEco
  // groups that are kitchens, shaped like the organization list it replaces.
  return wrap(async (): Promise<PublicOrganization[]> =>
    (await client.kitchen.myKitchens()).kitchens.map((k) => ({ id: k.id, name: k.name, slug: k.slug, createdAt: k.createdAt })),
  );
}

export function useGroups(): AsyncState<PublicOrganization[]> & { fetching: boolean } {
  const { client } = useSession();
  const state = useApiQuery(qk.orgs(), () => loadGroups(client));
  const fetching = useIsFetching({ queryKey: qk.orgs() }) > 0;
  return { ...state, fetching };
}

/** Your profile (`qk.profile()`); the cold-boot splash reads it the same way. */
export function loadProfile(client: Client) {
  return wrap(async () => (await client.auth.getProfile()).user);
}

/** The signed-in person. `enabled: false` holds the read (the kitchen layout, until the session is ready). */
export function useProfile(opts?: { enabled?: boolean }): AsyncState<AuthUser> {
  const { client } = useSession();
  return useApiQuery(qk.profile(), () => loadProfile(client), opts);
}

/**
 * After the person renames themselves (SI-6): write the saved profile in
 * place, and refresh every read that carries names (CP-9), so Home, People
 * and a group's members show the new name.
 */
export function applyNewName(qc: QueryClient, user: AuthUser): void {
  qc.setQueryData(qk.profile(), user);
  for (const queryKey of NAME_READS) void qc.invalidateQueries({ queryKey });
}
