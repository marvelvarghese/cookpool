// The Finalize sheet's split modes and Post to Pantry (cookpool-shared-kitchen
// KS-7): Equal, Servings, Exact ₹ and % resolved by the worker into exact
// paise (largest remainder, adding up to the total), Exact and % refused
// unless they add up, and a draft dish posted to its kitchen's pantry (open
// for claims).

import type { DishResponse, KitchenDish } from "@saas/contracts/kitchen";
import { modeAmounts, sharesForMode, type ParsedModeSplit } from "@kitchen-worker/split";
import { createHarness, envelope, newGroup, type Envelope, type Group, type Harness } from "./harness.js";

const member = (subjectId: string, extra: Partial<ParsedModeSplit["members"][number]> = {}) => ({
  subjectId, servings: null, exactMinor: null, percentBp: null, ...extra,
});

describe("modeAmounts", () => {
  it("splits Equal by largest remainder, the odd paisa to the earlier member", () => {
    expect(modeAmounts(1000, { mode: "equal", members: [member("a"), member("b"), member("c")] })).toEqual([334, 333, 333]);
    expect(modeAmounts(1001, { mode: "equal", members: [member("a"), member("b"), member("c")] })).toEqual([334, 334, 333]);
  });

  it("splits Servings by weight", () => {
    const split: ParsedModeSplit = { mode: "servings", members: [member("a", { servings: 2 }), member("b", { servings: 1 })] };
    expect(modeAmounts(1000, split)).toEqual([667, 333]);
  });

  it("splits % by basis points, and refuses percents not making 100", () => {
    const ok: ParsedModeSplit = { mode: "percent", members: [member("a", { percentBp: 3333 }), member("b", { percentBp: 3333 }), member("c", { percentBp: 3334 })] };
    const amounts = modeAmounts(10000, ok) as number[];
    expect(amounts.reduce((s, n) => s + n, 0)).toBe(10000);
    expect(amounts).toEqual([3333, 3333, 3334]);
    expect(typeof modeAmounts(10000, { mode: "percent", members: [member("a", { percentBp: 5000 })] })).toBe("string");
  });

  it("keeps Exact as sent, and refuses amounts not adding up", () => {
    const ok: ParsedModeSplit = { mode: "exact", members: [member("a", { exactMinor: 700 }), member("b", { exactMinor: 300 })] };
    expect(modeAmounts(1000, ok)).toEqual([700, 300]);
    expect(typeof modeAmounts(1000, { mode: "exact", members: [member("a", { exactMinor: 900 })] })).toBe("string");
  });

  it("always adds up to the total", () => {
    for (const total of [1, 7, 99, 12345, 21100]) {
      for (let n = 1; n <= 7; n += 1) {
        const members = Array.from({ length: n }, (_, i) => member(`m${i}`, { servings: i + 1 }));
        for (const mode of ["equal", "servings"] as const) {
          const amounts = modeAmounts(total, { mode, members }) as number[];
          expect(amounts.reduce((s, a) => s + a, 0)).toBe(total);
        }
      }
    }
  });

  it("writes every member as an exact share", () => {
    expect(sharesForMode(10, { mode: "equal", members: [member("a"), member("b")] })).toEqual([
      { subjectId: "a", portionsHalf: null, exactMinor: 5 },
      { subjectId: "b", portionsHalf: null, exactMinor: 5 },
    ]);
  });
});

const NOW = new Date("2026-12-05T12:00:00.000Z");
const RAHUL = "usr_rahul";
const ANU = "usr_anu";
const DEV = "usr_dev";

describe("the routes", () => {
  let h: Harness;
  let flat: Group;

  beforeEach(() => {
    h = createHarness({ deps: { now: () => NOW } });
    flat = newGroup("Flat 4B");
    h.grant(RAHUL, flat, "builder");
    h.grant(ANU, flat, "owner");
    h.grant(DEV, flat, "builder");
  });
  afterEach(() => h.close());

  async function call<T>(method: string, url: string, as: string, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
    const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}) });
    return { status: res.status, body: await envelope<T>(res) };
  }
  const me = (rest: string) => `/v1/kitchen/me/${rest}`;
  const dishPath = (dish: KitchenDish, rest: string) => `/v1/organizations/${flat.publicId}/kitchen/dishes/${dish.id}/${rest}`;

  /** ₹100.01 of extras for 4 portions, assigned in Flat 4B. */
  async function draft(): Promise<KitchenDish> {
    const res = await call<DishResponse>("POST", me("dishes"), RAHUL, {
      name: "Khichdi", orgId: flat.publicId, portionsHalf: 8, extrasMinor: 10001, splitMode: "assign",
    });
    expect(res.status).toBe(201);
    expect(res.body.data.dish).toMatchObject({ state: "draft", totalMinor: 10001 });
    return res.body.data.dish;
  }

  it("saves an Equal draft as exact shares that add up to the total", async () => {
    const dish = await draft();
    const res = await call<DishResponse>("PUT", dishPath(dish, "shares"), RAHUL, {
      mode: "equal", members: [{ subjectId: RAHUL }, { subjectId: ANU }, { subjectId: DEV }],
    });
    expect(res.status).toBe(200);
    const saved = res.body.data.dish;
    expect(saved.state).toBe("draft");
    expect(saved.shares.map((s) => [s.subjectId, s.exactMinor])).toEqual([[RAHUL, 3334], [ANU, 3334], [DEV, 3333]]);
  });

  it("refuses % that does not make 100 and Exact that does not add up", async () => {
    const dish = await draft();
    const pct = await call("PUT", dishPath(dish, "shares"), RAHUL, {
      mode: "percent", members: [{ subjectId: RAHUL, percentBp: 5000 }, { subjectId: ANU, percentBp: 4000 }],
    });
    expect(pct.status).toBe(422);
    const exact = await call("PUT", dishPath(dish, "shares"), RAHUL, {
      mode: "exact", members: [{ subjectId: RAHUL, exactMinor: 5000 }, { subjectId: ANU, exactMinor: 5000 }],
    });
    expect(exact.status).toBe(422);
  });

  it("finalizes a Servings split, and corrects it by %", async () => {
    const dish = await draft();
    await call("PUT", dishPath(dish, "shares"), RAHUL, {
      mode: "servings", members: [{ subjectId: RAHUL, servings: 1 }, { subjectId: ANU, servings: 3 }],
    });
    const done = await call<DishResponse>("POST", dishPath(dish, "finalize"), RAHUL);
    expect(done.status).toBe(200);
    expect(done.body.data.dish.state).toBe("finalized");
    const owed = Object.fromEntries(done.body.data.dish.amounts.map((a) => [a.subjectId, a.owedMinor]));
    expect(owed).toEqual({ [RAHUL]: 2500, [ANU]: 7501 });
    const fixed = await call<DishResponse>("POST", dishPath(dish, "correct"), RAHUL, {
      mode: "percent", members: [{ subjectId: ANU, percentBp: 5000 }, { subjectId: DEV, percentBp: 5000 }],
    });
    expect(fixed.status).toBe(200);
    const after = Object.fromEntries(fixed.body.data.dish.amounts.map((a) => [a.subjectId, a.owedMinor]));
    expect(after[ANU]! + after[DEV]!).toBe(10001);
  });

  it("posts a draft dish to the pantry: open for claims, once", async () => {
    const dish = await draft();
    expect((await call("POST", me(`dishes/${dish.id}/post`), ANU)).status).toBe(403);
    const posted = await call<DishResponse>("POST", me(`dishes/${dish.id}/post`), RAHUL);
    expect(posted.status).toBe(200);
    expect(posted.body.data.dish).toMatchObject({ state: "open", splitMode: "claims" });
    expect((await call<DishResponse>("POST", me(`dishes/${dish.id}/post`), RAHUL)).body.data.dish.state).toBe("open");
    const claim = await call<DishResponse>("PUT", dishPath(dish, "claims/me"), DEV, { portionsHalf: 2 });
    expect(claim.status).toBe(200);
  });

  it("refuses to post a dish just for its cook", async () => {
    const res = await call<DishResponse>("POST", me("dishes"), RAHUL, { name: "Toast", portionsHalf: 2, extrasMinor: 100, splitMode: "assign" });
    expect((await call("POST", me(`dishes/${res.body.data.dish.id}/post`), RAHUL)).status).toBe(409);
  });
});
