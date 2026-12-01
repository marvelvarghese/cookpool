import type { CompleteLoginResult } from "../../../../apps/identity-worker/src/services/auth";
import type { createAuthService } from "../../../../apps/identity-worker/src/services/auth";

/**
 * A signed-in session for tests (SX-3): resolve the person as a SplitEco
 * sign-in would (by email, no link yet) and issue the session.
 */
export async function signInForTest(
  auth: ReturnType<typeof createAuthService>,
  email: string,
  sub = `sub_${email}`,
): Promise<CompleteLoginResult> {
  const resolved = await auth.resolveSplitecoUser({ linkedUserId: null, sub, email, displayName: null });
  if ("error" in resolved) throw new Error(`resolveSplitecoUser failed: ${resolved.error}`);
  const session = await auth.issueSession(resolved.user, { method: "oidc", provider: "spliteco" });
  if ("error" in session) throw new Error("issueSession failed");
  return session;
}
