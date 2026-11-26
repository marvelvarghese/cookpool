import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { QueryClient } from "@tanstack/react-query";
import { MAX_AGE_MS, MAX_BYTES, savable, snapshot, usable } from "@/lib/saved-data";

// cookpool-native NV-4: the app opens with the last data you saw. A copy of
// the kitchen's and Money's reads is kept on the phone per account, put back
// before the pages mount, and dropped for another build, after a week, and
// on sign-out.

const APP = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${APP}/${p}`, "utf8");

describe("what is kept on the phone", () => {
  it.each([
    [["money", "groups"]],
    [["kitchenPantry", "items", "pnt_1"]],
    [["kitchenLedger", "org_1", "balances"]],
    [["kitchenMe", "inbox"]],
    [["orgs"]],
    [["profile"]],
  ])("keeps %j", (key) => expect(savable(key)).toBe(true));

  it.each([
    [["auth", "passkeys"]],
    [["joinCode", "org_1"]],
    [["joinPreview", "AB12"]],
    [["push", "key"]],
    [["assistants", "delegations"]],
    [["configSecrets", "org_1"]],
    [["apiKeys", "org_1"]],
    [["billingSummary", "org_1"]],
    [["kitchenPantry", "search", "rice"]],
    [["kitchenCommunity", "search", "asha"]],
    [["kitchenRecipeBook", "link", "CODE"]],
    [["kitchenPantry", "history", "milk"]],
    [[42]],
  ])("never keeps %j", (key) => expect(savable(key)).toBe(false));
});

describe("a saved copy", () => {
  const qc = () => {
    const c = new QueryClient();
    c.setQueryData(["money", "groups"], [{ id: "org_1", name: "Flat 4B" }]);
    c.setQueryData(["auth", "passkeys"], [{ id: "pk_1" }]);
    return c;
  };

  it("holds only the successful, savable reads", () => {
    const e = snapshot(qc(), "build-1", 1_000);
    expect(e?.buster).toBe("build-1");
    expect(e?.savedAt).toBe(1_000);
    expect(e?.state.queries.map((q) => q.queryKey)).toEqual([["money", "groups"]]);
    expect(e?.state.mutations).toEqual([]);
  });

  it("is not kept when it is too big", () => {
    const c = new QueryClient();
    c.setQueryData(["kitchenPantry", "items", "big"], "x".repeat(MAX_BYTES + 10));
    expect(snapshot(c, "b", 1)).toBeNull();
  });

  it("is put back only for this build, and within a week", () => {
    const e = snapshot(qc(), "build-1", 1_000)!;
    expect(usable(e, "build-1", 1_000 + 60_000)).toBe(true);
    expect(usable(e, "build-2", 1_000)).toBe(false);
    expect(usable(e, "build-1", 1_000 + MAX_AGE_MS + 1)).toBe(false);
    expect(usable(e, "build-1", 500)).toBe(false); // from the future: a clock that moved
    expect(usable(null, "build-1", 1_000)).toBe(false);
    expect(usable({ buster: "build-1", savedAt: 1_000 }, "build-1", 1_000)).toBe(false);
  });
});

describe("wiring", () => {
  it("the pages mount once the copy is back (or 400 ms passed)", () => {
    const layout = read("app/(kitchen)/layout.tsx");
    expect(layout).toContain("const restored = useSavedDataRestored();");
    expect(layout).toContain("const ready = signedIn && restored;");
    expect(read("components/shell/saved-data.tsx")).toContain("RESTORE_WAIT_MS = 400");
  });

  it("is under the session, around the app, once", () => {
    const p = read("app/providers.tsx");
    expect(p.match(/<SavedData>/g)).toHaveLength(1);
    expect(p.indexOf("<SessionProvider>")).toBeLessThan(p.indexOf("<SavedData>"));
  });

  it("is per account (a hash of the token, never the token), and signing out deletes every copy", () => {
    const lib = read("lib/saved-data.ts");
    expect(lib).toContain('crypto.subtle.digest("SHA-256"');
    expect(read("components/shell/saved-data.tsx")).toContain("accountKey(token)");
    const session = read("lib/session.tsx");
    const out = session.slice(session.indexOf("if (!t) {"), session.indexOf("}", session.indexOf("if (!t) {")));
    expect(out).toContain("forgetSavedData()");
  });

  it("writes after a change settles, and at once when the app is hidden", () => {
    const ui = read("components/shell/saved-data.tsx");
    expect(ui).toContain('e.type === "updated" && e.action.type === "success"');
    expect(ui).toContain('document.visibilityState === "hidden"');
  });
});
