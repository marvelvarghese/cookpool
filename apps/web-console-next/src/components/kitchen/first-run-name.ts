import { nameStepPath } from "@/lib/safe-next";
import { cleanDisplayName } from "./display-name";

/*
 * The first-run name check, alone (sign-in.ts's, cookpool-native NV-17): the
 * kitchen layout asks it on every launch, and importing it from sign-in.ts
 * put the whole sign-in flow on every tab.
 */

/** Whether a profile still needs a name: no `displayName`, or only spaces. */
export function needsName(user: { displayName?: string | null } | null | undefined): boolean {
  return !!user && cleanDisplayName(user.displayName) === "";
}

/** A profile read (`GET /v1/auth/profile`) as the first-run checks see it. */
export type ProfileRead =
  | { ok: true; user: { id: string; email: string; displayName: string | null } }
  | { ok: false; status: number };

/**
 * The kitchen's once-only ask, for someone who signed in before the Name step
 * existed: where to send them, or null. Only a profile that was read and has
 * no name, and only if this device has not asked this person yet
 * (`askedFor`, which the caller sets before redirecting) — so a failed read,
 * a skip, or a Name step that cannot read the profile never brings them
 * back here.
 */
export function firstRunRedirect(read: ProfileRead | null, askedFor: string | null, here: string): string | null {
  if (!read || !read.ok || !needsName(read.user)) return null;
  if (askedFor === read.user.id) return null;
  return nameStepPath(here);
}
