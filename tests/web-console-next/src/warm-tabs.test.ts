import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { QueryClient } from "@tanstack/react-query";
import { WARM_AT_ONCE, warm, warmReads, type WarmRead } from "@/components/kitchen/warm-tabs";
import { qk } from "@/lib/query";

// cookpool-native NV-4: once the first screen is up and the phone is idle,
// the four tabs' first reads are fetched into the same cache entries the tabs
// read, a few at a time, so switching tabs never shows a skeleton.

const KITCHEN = `${cwd()}/../../apps/web-console-next/src/components/kitchen`;
const read = (f: string) => readFileSync(`${KITCHEN}/${f}`, "utf8");

describe("warming", () => {
  it(`runs at most ${WARM_AT_ONCE} at once, every read, and a failure stops nothing`, async () => {
    let inFlight = 0;
    let most = 0;
    const done: number[] = [];
    const reads: WarmRead[] = Array.from({ length: 8 }, (_, i) => ({
      key: ["k", i],
      run: async () => {
        inFlight += 1;
        most = Math.max(most, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight -= 1;
        if (i === 2) throw new Error("offline");
        done.push(i);
      },
    }));
    await warm(new QueryClient(), reads);
    expect(most).toBe(WARM_AT_ONCE);
    expect(done.sort()).toEqual([0, 1, 3, 4, 5, 6, 7]);
  });

  it("stops when the session ends", async () => {
    let ran = 0;
    let live = true;
    const reads: WarmRead[] = Array.from({ length: 6 }, () => ({ key: ["k"], run: async () => { ran += 1; live = false; } }));
    await warm(new QueryClient(), reads, 1, () => live);
    expect(ran).toBe(1);
  });

  it("reads every tab's first entries", () => {
    const keys = warmReads({} as never).map((r) => JSON.stringify(r.key));
    for (const k of [qk.orgs(), qk.kitchenMyBalances(), qk.kitchenPantries(), qk.kitchenPantryItems("all"), qk.moneyGroups(), ["money", "balances"], qk.kitchenInbox(), qk.kitchenMyDishes(), qk.kitchenMyProfile()])
      expect(keys).toContain(JSON.stringify(k));
    // Nothing about sign-in.
    expect(keys.some((k) => k.includes("auth") || k.includes("passkey") || k.includes("assistants"))).toBe(false);
  });
});

describe("the tabs and the warm-up share their loaders", () => {
  it.each([
    ["data.ts", "useApiQuery(qk.orgs(), () => loadGroups(client))"],
    ["people-data.ts", "qk.kitchenMyBalances(), () => loadMyBalances(client))"],
    ["pantry-data.ts", "qk.kitchenPantries(), () => loadPantries(client))"],
    ["kitchen-staples-data.ts", "qk.kitchenStaples(), () => loadStaples(client)"],
    ["recipes-data.ts", "qk.kitchenCookNow(), () => loadCookNow(client)"],
    ["inbox-data.ts", "qk.kitchenInbox(), () => loadInbox(client)"],
    ["ask-data.ts", "qk.kitchenAsks(), () => loadAsks(client)"],
    ["restock-data.ts", "qk.kitchenRestock(), () => loadRestock(client)"],
    ["cooks-data.ts", "loadDishesPage(client, typeof pageParam"],
    ["community-data.ts", "qk.kitchenMyProfile(), () => loadMyCommunityProfile(client)"],
    ["canvas-money-ui.tsx", "queryKey: qk.moneyGroups(), queryFn: () => loadMoneyGroups(client)"],
    ["canvas-money-ui.tsx", "queryKey: MONEY_BALANCES_KEY, queryFn: () => loadMoneyBalances(client)"],
  ])("%s", (file, line) => expect(read(file)).toContain(line));

  it("starts after the first screen, when idle, in the new frame only", () => {
    const src = read("warm-tabs-hook.ts");
    expect(src).toContain("if (!ready || !token || !newFrame()) return;");
    // NV-5: the warm-up's own code (every tab's data module) loads only then.
    expect(src).toContain('import("./warm-tabs")');
    expect(src).toContain("requestIdleCallback");
    expect(readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/layout.tsx`, "utf8")).toContain("useWarmTabs(ready);");
  });
});
