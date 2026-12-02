// splitecoFetch (cookpool-on-spliteco SX-3): server-side calls to SplitEco ride
// the SPLITECO_API service binding when bound (Cloudflare blocks same-account
// workers.dev fetches, error 1042), else plain global fetch.
import { splitecoFetch, splitecoFetcher } from "@saas/contracts/spliteco-fetch";

describe("splitecoFetch", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("uses the binding when bound, keeping the full URL, method, headers and body", async () => {
    let globalCalls = 0;
    globalThis.fetch = (async () => {
      globalCalls++;
      return new Response("global");
    }) as typeof fetch;
    const calls: Request[] = [];
    const env = {
      SPLITECO_API: {
        fetch: async (r: Request) => {
          calls.push(r);
          return new Response("bound");
        },
      },
    };
    const res = await splitecoFetch<Response>(env, "https://opensplit-api-edge-stage.example.dev/oauth/token?x=1", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=refresh_token",
    });
    expect(await res.text()).toBe("bound");
    expect(globalCalls).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://opensplit-api-edge-stage.example.dev/oauth/token?x=1");
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.headers.get("content-type")).toBe("application/x-www-form-urlencoded");
    expect(await calls[0]!.text()).toBe("grant_type=refresh_token");
  });

  it("falls back to global fetch when unbound", async () => {
    const seen: unknown[] = [];
    globalThis.fetch = (async (input: unknown) => {
      seen.push(input);
      return new Response("global");
    }) as typeof fetch;
    const res = await splitecoFetcher<typeof fetch>({})("http://localhost:8788/.well-known/openid-configuration");
    expect(await res.text()).toBe("global");
    expect(seen).toEqual(["http://localhost:8788/.well-known/openid-configuration"]);
  });
});
