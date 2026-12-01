import { createClient } from "@web-console-next/lib/api";
import { rememberLoginNext, takeLoginNext } from "@web-console-next/lib/login-return";

// Cookpool SI-5: the session ends on a 401, and sign-in's `next` rides in
// this tab only. (Join after sign-in went with the join links, SX-7.)

type FetchArgs = [RequestInfo | URL, RequestInit | undefined];

describe("createClient reports a 401 to the session's token", () => {
  const realFetch = globalThis.fetch;
  let calls: FetchArgs[] = [];
  let status = 401;

  beforeEach(() => {
    calls = [];
    status = 401;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push([input, init]);
      const body =
        status === 200
          ? { data: { providers: [] }, meta: { requestId: "req_t" } }
          : { error: { code: status === 401 ? "unauthenticated" : "internal_error", message: "x", requestId: "req_t" } };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const target = {
    name: "stage",
    url: "https://cookpool-api-edge-stage.unrouted.workers.dev",
    directUrl: "https://cookpool-api-edge-stage.unrouted.workers.dev",
  };

  it("tells the session when the API refuses its token", async () => {
    let reports = 0;
    const client = createClient(target, "tok_old", () => (reports += 1));
    await expect(client.auth.getSession()).rejects.toMatchObject({ status: 401 });
    expect(reports).toBe(1);
    // The token was sent as before.
    expect(new Headers(calls[0]?.[1]?.headers).get("authorization")).toBe("Bearer tok_old");
  });

  it("does not report other failures, or successes", async () => {
    let reports = 0;
    const client = createClient(target, "tok", () => (reports += 1));
    status = 500;
    await expect(client.auth.getSession()).rejects.toBeTruthy();
    status = 200;
    await client.auth.listOAuthProviders();
    expect(reports).toBe(0);
  });

  it("does not report a 401 to a request that carried no token", async () => {
    let reports = 0;
    const signedIn = createClient(target, "tok", () => (reports += 1));
    // The signed-out join preview never sends the token (SI-4's anonymous flag).
    await expect(signedIn.memberships.previewJoinPublic("KTCH2345")).rejects.toMatchObject({ status: 401 });
    expect(new Headers(calls[0]?.[1]?.headers).has("authorization")).toBe(false);
    // And a client with no token has nothing to report.
    const signedOut = createClient(target, null, () => (reports += 1));
    await expect(signedOut.auth.getSession()).rejects.toMatchObject({ status: 401 });
    expect(reports).toBe(0);
  });
});

describe("the next stash (sessionStorage, this tab only)", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = "window" in g;

  beforeAll(() => {
    g.window = {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
  });

  afterAll(() => {
    if (!hadWindow) delete g.window;
  });

  beforeEach(() => store.clear());


  it("is read once", () => {
    rememberLoginNext("/groups/flat-4b");
    expect(takeLoginNext()).toBe("/groups/flat-4b");
    expect(takeLoginNext()).toBeNull();
  });
});
