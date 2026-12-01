import { createFakeRepository } from "./helpers/fake-repository";
import crypto from "node:crypto";

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: crypto.webcrypto });
}
if (typeof globalThis.crypto.randomUUID !== "function") {
  (globalThis.crypto as unknown as { randomUUID: () => string }).randomUUID = () => crypto.randomUUID();
}

import { createAuthService } from "../../../apps/identity-worker/src/services/auth";
import {
  parseSessionToken,
  buildSessionToken,
} from "../../../apps/identity-worker/src/ids";
import { signInForTest } from "./helpers/sign-in";

describe("Auth Service", () => {
  const fixedNow = new Date("2026-01-15T10:00:00.000Z");

  describe("resolveSplitecoUser (SX-3)", () => {
    it("creates a user from SplitEco's email and records user.created", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });
      const r = await auth.resolveSplitecoUser({ linkedUserId: null, sub: "s1", email: "New@Example.com", displayName: "Anu" });
      if ("error" in r) throw new Error(r.error);
      expect(r.created).toBe(true);
      expect(r.user.emailLower).toBe("new@example.com");
      expect(r.user.displayName).toBe("Anu");
      expect(repo._securityEvents.at(-1)!.eventType).toBe("user.created");
    });

    it("takes the user with the same email when there is no link yet", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });
      const first = await auth.resolveSplitecoUser({ linkedUserId: null, sub: "s1", email: "a@x.test", displayName: null });
      const again = await auth.resolveSplitecoUser({ linkedUserId: null, sub: "s1", email: "A@x.test", displayName: null });
      if ("error" in first || "error" in again) throw new Error("failed");
      expect(again.user.id).toBe(first.user.id);
      expect(again.created).toBe(false);
    });

    it("returns the linked user, whatever the email says", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });
      const first = await auth.resolveSplitecoUser({ linkedUserId: null, sub: "s1", email: "a@x.test", displayName: null });
      if ("error" in first) throw new Error("failed");
      const linked = await auth.resolveSplitecoUser({ linkedUserId: first.user.id, sub: "s1", email: "changed@x.test", displayName: null });
      if ("error" in linked) throw new Error("failed");
      expect(linked.user.id).toBe(first.user.id);
    });

    it("refuses a new person without an email", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });
      const r = await auth.resolveSplitecoUser({ linkedUserId: null, sub: "s1", email: null, displayName: null });
      expect(r).toEqual({ error: "email_required", message: expect.any(String) });
    });
  });

  describe("getSession", () => {
    it("resolves valid session", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      const result = await auth.getSession(complete.token);
      expect("error" in result).toBe(false);
      if ("error" in result) return;
      expect(result.user.email).toBe("user@example.com");
      expect(result.user.id).toMatch(/^usr_[0-9a-f]{32}$/);
      expect(result.session.id).toMatch(/^ses_[0-9a-f]{32}$/);
    });

    it("returns unauthenticated for malformed token", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const result = await auth.getSession("not-a-valid-token");
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("unauthenticated");
    });

    it("returns unauthenticated for unknown token", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const result = await auth.getSession("sps_ses_00000000000000000000000000000000.deadbeef");
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("unauthenticated");
    });

    it("returns unauthenticated for expired session", async () => {
      const repo = createFakeRepository();
      let currentTime = fixedNow;
      const auth = createAuthService({ repo, now: () => currentTime });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      currentTime = new Date(fixedNow.getTime() + 31 * 24 * 60 * 60 * 1000);
      const result = await auth.getSession(complete.token);
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("unauthenticated");
      expect(result.message).toContain("expired");
    });

    it("returns unauthenticated for revoked session", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);
      const result = await auth.getSession(complete.token);
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("unauthenticated");
      expect(result.message).toContain("revoked");
    });

    it("does not record security events for read-only session check", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      const eventCountBefore = repo._securityEvents.length;
      await auth.getSession(complete.token);
      expect(repo._securityEvents.length).toBe(eventCountBefore);
    });
  });

  describe("logout", () => {
    it("revokes a valid session", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      const result = await auth.logout(complete.token);
      expect("error" in result).toBe(false);
      expect("success" in result && result.success).toBe(true);
    });

    it("is idempotent for already-revoked session", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);
      const result = await auth.logout(complete.token);
      expect("error" in result).toBe(false);
    });

    it("returns unauthenticated for invalid token", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const result = await auth.logout("garbage");
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("unauthenticated");
    });

    it("records session.revoked security event", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);

      const revokeEvent = repo._securityEvents.find((e) => e.eventType === "session.revoked");
      expect(revokeEvent).toBeDefined();
      expect(revokeEvent!.outcome).toBe("success");
    });

    it("session.revoked event contains userId and sessionId UUIDs", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);

      const event = repo._securityEvents.find((e) => e.eventType === "session.revoked")!;
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
      expect(event.userId).toMatch(uuidRe);
      expect(event.sessionId).toMatch(uuidRe);
      expect(event.userId).toBe([...repo._users.keys()][0]);
      expect(event.sessionId).toBe([...repo._sessions.keys()][0]);
    });

    it("does not record duplicate event for already-revoked session", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);
      const countAfterFirst = repo._securityEvents.filter((e) => e.eventType === "session.revoked").length;
      await auth.logout(complete.token);
      const countAfterSecond = repo._securityEvents.filter((e) => e.eventType === "session.revoked").length;
      expect(countAfterSecond).toBe(countAfterFirst);
    });

    it("session.revoked event does not contain secrets", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);

      const event = repo._securityEvents.find((e) => e.eventType === "session.revoked")!;
      const json = JSON.stringify(event);
      expect(json).not.toContain(complete.token);
      expect(event.metadata).not.toHaveProperty("token");
      expect(event.metadata).not.toHaveProperty("tokenHash");
      expect(event.metadata).not.toHaveProperty("secret");
    });

    it("returns internal_error when event recording fails", async () => {
      const repo = createFakeRepository();
      const auth = createAuthService({ repo, now: () => fixedNow });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      repo.recordSecurityEvent = async () => ({ ok: false, error: { kind: "internal" as const, message: "db error" } });

      const result = await auth.logout(complete.token);
      expect("error" in result).toBe(true);
      if (!("error" in result)) return;
      expect(result.error).toBe("internal_error");
    });

    it("propagates request context to session.revoked event", async () => {
      const repo = createFakeRepository();
      const ctx = { requestId: "req_logout1", ip: "10.0.0.1", userAgent: "CLI/2.0" };
      const auth = createAuthService({ repo, now: () => fixedNow, ctx });

      const complete = await signInForTest(auth, "user@example.com");
      if ("error" in complete) throw new Error("completeLogin failed");

      await auth.logout(complete.token);

      const event = repo._securityEvents.find((e) => e.eventType === "session.revoked")!;
      expect(event.requestId).toBe("req_logout1");
      expect(event.ip).toBe("10.0.0.1");
      expect(event.userAgent).toBe("CLI/2.0");
    });
  });
});

describe("UUID/public-ID mapping", () => {
  it("parseSessionToken extracts UUID from token", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    const token = buildSessionToken(uuid, "secrethex");
    const result = parseSessionToken(token);
    expect(result).toEqual({ sessionId: uuid, secret: "secrethex" });
  });

  it("parseSessionToken returns null for invalid hex length", () => {
    expect(parseSessionToken("sps_ses_tooshort.secret")).toBeNull();
  });

  it("parseSessionToken returns null for missing prefix", () => {
    expect(parseSessionToken("ses_abc.secret")).toBeNull();
  });

  it("parseSessionToken returns null for missing dot", () => {
    expect(parseSessionToken("sps_ses_00000000000000000000000000000000")).toBeNull();
  });

});

describe("buildSessionToken", () => {
  it("builds correct format from UUID", () => {
    const token = buildSessionToken("550e8400-e29b-41d4-a716-446655440000", "mysecret");
    expect(token).toBe("sps_ses_550e8400e29b41d4a716446655440000.mysecret");
  });
});
