import type { DelegationsRepository, IdentityRepository, User } from "@saas/db/identity";
import type { DelegationActor } from "@saas/contracts/delegations";
import { resolveDelegatedToken } from "./delegations.js";
import { hashSha256 } from "../crypto.js";
import {
  generateUserId,
  generateSessionId,
  generateSecurityEventId,
  generateTokenSecret,
  buildSessionToken,
  parseSessionToken,
  userPublicId,
  sessionPublicId,
  parseUserPublicId,
} from "../ids.js";

export interface RequestContext {
  requestId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

export interface AuthServiceDeps {
  repo: IdentityRepository;
  now: () => Date;
  ctx?: RequestContext;
  /**
   * Delegated tokens (cookpool-mcp MC-2). Without it a `sps_dlg_` token
   * resolves as nothing — only /v1/auth/resolve needs to pass it.
   */
  delegations?: DelegationsRepository;
}

export interface CompleteLoginResult {
  token: string;
  expiresAt: Date;
  user: { id: string; email: string; displayName: string | null };
}

export interface SplitecoSignInInput {
  /** The Cookpool user already linked to this SplitEco sub, if any. */
  linkedUserId: string | null;
  /** The SplitEco `sub`. */
  sub: string;
  /** SplitEco's email for the person (every SplitEco email is proven at sign-up). */
  email: string | null;
  displayName: string | null;
}

export interface SplitecoSignInError {
  error: "email_required" | "internal_error";
  message: string;
}

export interface GetSessionResult {
  session: { id: string; expiresAt: Date; createdAt: Date };
  user: { id: string; email: string; displayName: string | null; lastOrgSlug: string | null };
}

export interface GetSessionError {
  error: "unauthenticated";
  message: string;
}

export interface LogoutError {
  error: "unauthenticated" | "internal_error";
  message: string;
}

export interface ResolveBearerResult {
  actorType: "user" | "service_principal";
  actorId: string;
  orgId?: string;
  projectId?: string | null;
  displayName?: string | null;
  email?: string | null;
  session?: { id: string; expiresAt: Date; createdAt: Date };
  user?: { id: string; email: string; displayName: string | null };
  /** A delegated token's (MC-2): the user acts through an assistant, within these scopes. No session. */
  delegation?: DelegationActor;
}

export interface ResolveBearerError {
  error: "unauthenticated";
  message: string;
}

export interface UpdateProfileResult {
  user: { id: string; email: string; displayName: string | null; lastOrgSlug: string | null };
}

export interface UpdateProfileError {
  error: "unauthenticated" | "forbidden" | "validation_failed" | "internal_error";
  message: string;
  details?: Record<string, unknown>;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function createAuthService(deps: AuthServiceDeps) {
  const { repo, now, ctx, delegations } = deps;

  function eventBase() {
    return {
      id: generateSecurityEventId(),
      requestId: ctx?.requestId ?? null,
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ?? null,
      occurredAt: now(),
    };
  }

  /**
   * Mint a session for a user who has just proved who they are, and record
   * `session.created`: the one place every sign-in (SplitEco, handoff)
   * gets its token from.
   */
  async function issueSession(
    user: User,
    metadata: Record<string, unknown>,
    extra: { challengeId?: string } = {},
  ): Promise<CompleteLoginResult | { error: "internal_error"; message: string }> {
    const sessionUuid = generateSessionId();
    const secret = generateTokenSecret();
    const tokenHash = await hashSha256(secret);
    const currentTime = now();
    const expiresAt = new Date(currentTime.getTime() + SESSION_TTL_MS);

    const sessionResult = await repo.createSession({
      id: sessionUuid,
      userId: user.id,
      tokenHash,
      expiresAt,
      createdAt: currentTime,
    });
    if (!sessionResult.ok) {
      return { error: "internal_error", message: "Failed to create session" };
    }

    const eventResult = await repo.recordSecurityEvent({
      ...eventBase(),
      eventType: "session.created",
      outcome: "success",
      userId: user.id,
      sessionId: sessionUuid,
      ...(extra.challengeId ? { challengeId: extra.challengeId } : {}),
      metadata,
    });
    if (!eventResult.ok) {
      return { error: "internal_error", message: "Failed to record security event" };
    }

    return {
      token: buildSessionToken(sessionUuid, secret),
      expiresAt,
      user: { id: userPublicId(user.id), email: user.email, displayName: user.displayName },
    };
  }

  async function getSession(token: string): Promise<GetSessionResult | GetSessionError> {
    const parsed = parseSessionToken(token);
    if (!parsed) {
      return { error: "unauthenticated", message: "Invalid token format" };
    }

    const tokenHash = await hashSha256(parsed.secret);
    // PERF12d: one JOIN (session + user) instead of two serial queries.
    const sessionResult = await repo.getSessionWithUserByTokenHash(tokenHash);

    if (!sessionResult.ok) {
      return { error: "unauthenticated", message: "Session not found" };
    }

    const { session, user } = sessionResult.value;
    if (session.revokedAt !== null) {
      return { error: "unauthenticated", message: "Session has been revoked" };
    }
    if (session.expiresAt.getTime() <= now().getTime()) {
      return { error: "unauthenticated", message: "Session has expired" };
    }

    return {
      session: { id: sessionPublicId(session.id), expiresAt: session.expiresAt, createdAt: session.createdAt },
      user: {
        id: userPublicId(user.id),
        email: user.email,
        displayName: user.displayName,
        lastOrgSlug: user.lastOrgSlug,
      },
    };
  }

  return {
    issueSession,

    /**
     * The Cookpool user for a SplitEco sign-in (SX-3): the linked one, else
     * the user with SplitEco's email, else a new one. The caller stores the
     * link (and the tokens) and then issues the session.
     */
    async resolveSplitecoUser(input: SplitecoSignInInput): Promise<{ user: User; created: boolean } | SplitecoSignInError> {
      if (input.linkedUserId) {
        const linked = await repo.getUserById(input.linkedUserId);
        if (linked.ok) return { user: linked.value, created: false };
        return { error: "internal_error", message: "Failed to resolve user" };
      }
      const email = (input.email ?? "").trim();
      if (!email) return { error: "email_required", message: "SplitEco gave no email" };
      const emailLower = email.toLowerCase();

      let user: User;
      let created = false;
      const byEmail = await repo.getUserByEmail(emailLower);
      if (byEmail.ok) {
        user = byEmail.value;
      } else {
        const made = await repo.createUser({
          id: generateUserId(),
          email,
          emailLower,
          displayName: input.displayName,
          createdAt: now(),
        });
        if (made.ok) {
          user = made.value;
          created = true;
        } else if (made.error.kind === "conflict") {
          const again = await repo.getUserByEmail(emailLower);
          if (!again.ok) return { error: "internal_error", message: "Failed to resolve user" };
          user = again.value;
        } else {
          return { error: "internal_error", message: "Failed to create user" };
        }
      }
      await repo.recordSecurityEvent({
        ...eventBase(),
        eventType: created ? "user.created" : "auth_identity.linked",
        outcome: "success",
        userId: user.id,
        metadata: { provider: "spliteco", method: "oidc", linkedExistingUser: !created },
      });
      return { user, created };
    },

    async getSession(token: string): Promise<GetSessionResult | GetSessionError> {
      return getSession(token);
    },

    async getProfile(token: string): Promise<GetSessionResult | GetSessionError> {
      // Profile read reuses session resolution — same shape.
      return getSession(token);
    },

    async updateProfile(
      token: string,
      input: { displayName?: string | null; lastOrgSlug?: string | null },
    ): Promise<UpdateProfileResult | UpdateProfileError> {
      // Validate session
      const sessionResult = await getSession(token);
      if ("error" in sessionResult) {
        return { error: "unauthenticated", message: sessionResult.message };
      }

      // Reject API-key/service-principal tokens (they don't parse as session tokens)
      const parsed = parseSessionToken(token);
      if (!parsed) {
        return { error: "forbidden", message: "API keys cannot update user profiles" };
      }

      // Resolve internal user ID from public ID
      const publicId = sessionResult.user.id;
      const uuid = parseUserPublicId(publicId);
      if (!uuid) {
        return { error: "internal_error", message: "Invalid user ID format" };
      }

      // Partial update: forward only the fields the caller provided.
      const patch: { displayName?: string | null; lastOrgSlug?: string | null; updatedAt: Date } = {
        updatedAt: now(),
      };
      const changedFields: string[] = [];
      if (input.displayName !== undefined) {
        patch.displayName = input.displayName;
        changedFields.push("displayName");
      }
      if (input.lastOrgSlug !== undefined) {
        patch.lastOrgSlug = input.lastOrgSlug;
        changedFields.push("lastOrgSlug");
      }

      const updateResult = await repo.updateUserProfile(uuid, patch);

      if (!updateResult.ok) {
        return { error: "internal_error", message: "Failed to update profile" };
      }

      // Record a security event only for meaningful identity changes. The
      // last-org hint updates on routine navigation, so it must not spam the
      // audit log.
      if (changedFields.includes("displayName")) {
        await repo.recordSecurityEvent({
          ...eventBase(),
          eventType: "user.profile.updated",
          outcome: "success",
          userId: uuid,
          metadata: { changedFields },
        });
      }

      const user = updateResult.value;
      return {
        user: {
          id: userPublicId(user.id),
          email: user.email,
          displayName: user.displayName,
          lastOrgSlug: user.lastOrgSlug,
        },
      };
    },

    async resolveBearer(token: string): Promise<ResolveBearerResult | ResolveBearerError> {
      // Try session token first (sps_ses_ prefix)
      const parsed = parseSessionToken(token);
      if (parsed) {
        const sessionResult = await getSession(token);
        if ("error" in sessionResult) {
          return { error: "unauthenticated", message: sessionResult.message };
        }
        return {
          actorType: "user",
          actorId: sessionResult.user.id,
          email: sessionResult.user.email,
          displayName: sessionResult.user.displayName,
          session: sessionResult.session,
          user: sessionResult.user,
        };
      }

      // A delegated token (sps_dlg_ prefix, MC-2): the user plus the
      // delegation's scopes, while it is live. Never falls through to the
      // API-key lookup.
      if (token.startsWith("sps_dlg_")) {
        const resolved = delegations ? await resolveDelegatedToken(delegations, token, now()) : null;
        if (!resolved) return { error: "unauthenticated", message: "Invalid bearer token" };
        const user = {
          id: userPublicId(resolved.user.id),
          email: resolved.user.email,
          displayName: resolved.user.displayName,
        };
        return {
          actorType: "user",
          actorId: user.id,
          email: user.email,
          displayName: user.displayName,
          user,
          delegation: resolved.delegation,
        };
      }

      // Try API key resolution
      const keyHash = await hashSha256(token);
      const apiKeyResult = await repo.getApiKeyByKeyHash(keyHash);
      if (!apiKeyResult.ok) {
        return { error: "unauthenticated", message: "Invalid bearer token" };
      }

      const apiKey = apiKeyResult.value;
      if (apiKey.status !== "active") {
        return { error: "unauthenticated", message: "API key is not active" };
      }
      if (apiKey.revokedAt !== null) {
        return { error: "unauthenticated", message: "API key has been revoked" };
      }
      if (apiKey.expiresAt !== null && apiKey.expiresAt.getTime() <= now().getTime()) {
        return { error: "unauthenticated", message: "API key has expired" };
      }

      // Resolve service principal for display name
      const spResult = await repo.getServicePrincipalById(apiKey.servicePrincipalId);
      const displayName = spResult.ok ? spResult.value.displayName : null;
      const projectId = spResult.ok ? spResult.value.projectId : null;

      return {
        actorType: "service_principal",
        actorId: `sp_${apiKey.servicePrincipalId.replace(/-/g, "")}`,
        orgId: apiKey.orgId,
        projectId,
        displayName,
      };
    },

    async logout(token: string): Promise<{ success: true } | LogoutError> {
      const parsed = parseSessionToken(token);
      if (!parsed) {
        return { error: "unauthenticated", message: "Invalid token format" };
      }

      const tokenHash = await hashSha256(parsed.secret);
      const sessionResult = await repo.getSessionByTokenHash(tokenHash);

      if (!sessionResult.ok) {
        return { error: "unauthenticated", message: "Session not found" };
      }

      const session = sessionResult.value;
      if (session.revokedAt === null) {
        await repo.revokeSession(session.id, now());

        const eventResult = await repo.recordSecurityEvent({
          ...eventBase(),
          eventType: "session.revoked",
          outcome: "success",
          userId: session.userId,
          sessionId: session.id,
          metadata: {},
        });

        if (!eventResult.ok) {
          return { error: "internal_error", message: "Failed to record security event" };
        }
      }

      return { success: true };
    },
  };
}
