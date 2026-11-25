import type { KitchenRecipe } from "@saas/contracts/kitchen";
import { frameRedirect } from "@web-console-next/lib/features";
import { createCookSessionStore, type SessionStorageLike } from "@web-console-next/lib/cook-session-store";
import {
  finishPlan,
  parseSession,
  refreshTakes,
  sessionFromRecipe,
  tickLine,
  type CookSession,
} from "@web-console-next/components/kitchen/cook-session";
import {
  backToSteps,
  chooseMode,
  countWhistle,
  goToStep,
  guideFromRecipe,
  guidedScreen,
  guidedSessionFromRecipe,
  longPrepDone,
  longPrepMarks,
  markStepDone,
  serverTimerIds,
  startAndGoOn,
  startCooking,
  startTimer,
  stepBy,
  tickPrep,
  tickTool,
  timerLabel,
  timerWord,
} from "@web-console-next/components/kitchen/cook-guided";
import {
  chipLabel,
  planHref,
  speechFor,
  stepScreen,
  timerBanner,
  timerStrip,
} from "@web-console-next/components/kitchen/cook-guided-screens";
import { guideStepLog } from "@web-console-next/components/kitchen/cook-guide-draft";
import { FLAT, ME, MEERA } from "./kitchen-pantry-fixtures";
import { CURRY, CURRY_ID, CURRY_MATCH, ITEMS, NOW, RAJMA, RAJMA_MATCH, at, curry, rajma } from "./kitchen-cook-guided-fixtures";

// cookpool-guided GC-5 (design §3, §5's posting): a recipe with steps cooks
// step by step in RC-6's session, one step at a time with its flame, chips,
// checkpoint and timer, waiting with Meanwhile and whistles, and the step log
// posted with the dish. Since cookpool-canvas CV-9 the screens are the Guided
// board's (canvas-guided.test.ts); these are the draft's rules.

/** A copy of `o` without `keys`. */
function without<T extends object, K extends keyof T>(o: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...o };
  for (const k of keys) delete copy[k];
  return copy;
}

/** The curry, Start step by step pressed and Start cooking at NOW: step 1 is open. */
function cooking(): CookSession {
  return startCooking(chooseMode(curry(), "guided", NOW), NOW);
}

/**
 * A whole cook of the curry, from NOW: each step's Done at its second, the
 * simmer started and gone on from, ticked from the strip after its 20 min,
 * then Finish on the last step at 37 min.
 */
function cookedCurry(): CookSession {
  let s = cooking();
  s = markStepDone(s, "c-oil", at(90));
  s = markStepDone(s, "c-onions", at(750));
  s = markStepDone(s, "c-sear", at(870));
  s = markStepDone(s, "c-yogurt", at(930));
  s = startAndGoOn(s, "c-simmer", at(930));
  s = markStepDone(s, "c-coriander", at(990));
  s = markStepDone(s, "c-check", at(1050));
  s = goToStep(s, "c-simmer", at(2130));
  s = markStepDone(s, "c-simmer", at(2160));
  return markStepDone(s, "c-salt", at(2220));
}

function memoryStorage(): SessionStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

describe("the draft (design §3)", () => {
  it("gains a guide from a recipe with guided steps: its steps and tools, nothing chosen, ticked or timed", () => {
    const g = curry().guide!;
    expect(g).toMatchObject({ mode: null, screen: "prep", current: null, cookStartedAt: null, timers: [], cancels: [], prepDone: [], toolsDone: [], screenOn: true, timesSaved: false });
    expect(g.steps.map((s) => s.key)).toEqual(CURRY.guidedSteps!.map((s) => s.key));
    expect(g.tools).toEqual(["Kadai with a lid", "Knife and board"]);
    // GC-7's learned range comes along with its step.
    expect(g.steps.find((s) => s.key === "c-onions")!.learned).toEqual({ lowSeconds: 420, highSeconds: 540, cooks: 23, samples: 40 });
    // RC-6's session is all there, as before.
    const rc6 = without(curry(), "guide");
    expect(rc6).toEqual(refreshTakes(sessionFromRecipe(CURRY, null, CURRY_MATCH, NOW), ITEMS));
  });

  it("has none for a recipe without guided steps: it skips the prompt and cooks as RC-6's session", () => {
    // A recipe read before GC-2 has no guided steps at all.
    const plain: KitchenRecipe = without(CURRY, "guidedSteps", "tools", "longPrep");
    expect(guideFromRecipe(plain)).toBeNull();
    expect(guideFromRecipe({ ...CURRY, guidedSteps: [] })).toBeNull();
    const s = guidedSessionFromRecipe(plain, null, CURRY_MATCH, NOW);
    expect("guide" in s).toBe(false);
    expect(s).toEqual(sessionFromRecipe(plain, null, CURRY_MATCH, NOW));
    expect(guidedScreen(s, true)).toBeNull();
  });

  it("keeps the mode, the step shown, each step's start and tick, the ticks and the running timers", () => {
    let s = cooking();
    expect(s.guide).toMatchObject({ mode: "guided", screen: "step", current: "c-oil", cookStartedAt: NOW.toISOString() });
    expect(s.guide!.times["c-oil"]).toEqual({ startedAt: NOW.toISOString(), doneAt: null });
    s = markStepDone(s, "c-oil", at(90));
    expect(s.guide!.times["c-oil"]).toEqual({ startedAt: NOW.toISOString(), doneAt: at(90).toISOString() });
    expect(s.guide).toMatchObject({ current: "c-onions" });
    s = tickTool(tickPrep(s, "p-chop", at(95)), 1);
    expect(s.guide).toMatchObject({ prepDone: ["p-chop"], toolsDone: [1] });
    s = startTimer(s, "c-onions", at(100));
    expect(s.guide!.timers).toEqual([
      {
        id: "t1",
        stepKey: "c-onions",
        label: "Step 2 done · Chicken curry",
        body: "Next: Add the chicken and sear it",
        endsAt: at(520).toISOString(),
        pausedLeftMs: null,
        totalMs: 420_000,
        serverId: null,
        push: "pending",
        pushNote: null,
        rang: false,
        seen: false,
      },
    ]);
  });

  it("survives a reload: a fresh store reads the same guide back, timers and all", () => {
    const storage = memoryStorage();
    const before = createCookSessionStore({ storage: () => storage, prefix: () => "cookpool.next" });
    const s = startAndGoOn(startTimer(markStepDone(cooking(), "c-oil", at(60)), "c-onions", at(61)), "p-rub", at(62));
    before.write(ME, s);
    const after = createCookSessionStore({ storage: () => storage, prefix: () => "cookpool.next" });
    const back = after.read(ME)!;
    expect(back).toEqual(s);
    expect(guidedScreen(back, true)).toBe("step");
    expect(stepScreen(back, at(120))!.header).toBe("STEP 2 OF 8 · 2 MIN IN");
  });

  it("drops a guide it can't read, and keeps the session's lines; a draft from before guided mode reads as it was", () => {
    const s = curry();
    const bad = parseSession(JSON.stringify({ ...s, guide: { ...s.guide, mode: "sometimes" } }))!;
    expect("guide" in bad).toBe(false);
    expect(bad.lines).toEqual(s.lines);
    expect(parseSession(JSON.stringify({ ...s, guide: { ...s.guide, timers: [{ id: 1 }] } }))!.guide).toBeUndefined();
    const old = without(s, "guide");
    expect(parseSession(JSON.stringify(old))).toEqual(old);
    expect(parseSession(JSON.stringify(s))).toEqual(s);
  });

  it("shows the prompt, then Before you start, a step or Done — only in the new frame", () => {
    expect(guidedScreen(curry(), true)).toBe("prompt");
    expect(guidedScreen(chooseMode(curry(), "guided", NOW), true)).toBe("prep");
    expect(guidedScreen(cooking(), true)).toBe("step");
    expect(guidedScreen(cookedCurry(), true)).toBe("done");
    expect(guidedScreen(cooking(), false)).toBeNull();
    expect(guidedScreen(null, true)).toBeNull();
  });
});

describe("the prompt (GuidePrompt, design §3.1)", () => {



});

describe("long prep, with the recipe page (GC-6)", () => {
  const key = `${rajma().recipeId}:r-soak`;



  it("tells the recipe page what this session did: done, or started with its server timer", () => {
    let s = startTimer(rajma(), "r-soak", NOW);
    expect(longPrepMarks(s)).toEqual({});
    s = { ...s, guide: { ...s.guide!, timers: s.guide!.timers.map((t) => ({ ...t, serverId: "tmr_soak", push: "set" as const })) } };
    expect(longPrepMarks(s)).toEqual({ [key]: { state: "started", at: NOW.toISOString(), endsAt: at(28_800).toISOString(), timerId: "tmr_soak" } });
    // Discard and Finish leave the soak pinging; Already done cancels it.
    expect(serverTimerIds(s)).toEqual([]);
    const done = longPrepDone(s, "r-soak", at(60));
    expect(done.guide!.cancels).toEqual(["tmr_soak"]);
    expect(longPrepMarks(done)).toEqual({ [key]: { state: "done", at: at(60).toISOString() } });
  });
});

describe("a step (GuideStep, design §3.3)", () => {
  const onions = () => markStepDone(cooking(), "c-oil", at(90));

  it("heads it STEP k OF N · M MIN IN, one segment per step, with the plan at this size", () => {
    const v = stepScreen(onions(), at(200))!;
    expect(v).toMatchObject({ number: 2, of: 8, header: "STEP 2 OF 8 · 3 MIN IN", progressLabel: "Step 2 of 8" });
    expect(v.segments).toEqual(["done", "current", "todo", "todo", "todo", "todo", "todo", "todo"]);
    expect(v.planHref).toBe(`/recipes/${CURRY_ID}/plan?f=450`);
    expect(planHref({ recipeId: null, factorMilli: null })).toBeNull();
  });

  it("shows the flame, the step's lines as scaled chips, the checkpoint, the timer at this size with its learned range, and the tip", () => {
    const v = stepScreen(onions(), at(200))!;
    expect(v.flame).toEqual({ level: 2, label: "Medium flame", hint: null });
    expect(v.text).toBe("Add the onions and a pinch of salt. Stir now and then.");
    expect(v.chips).toEqual([
      { key: "r:1", label: "2 onions", ticked: false, tickable: true, checkLabel: "Tick Onions" },
      { key: "r:4", label: "Salt", ticked: false, tickable: true, checkLabel: "Tick Salt" },
    ]);
    expect(v.checkpoint).toEqual({ sense: "look", word: "LOOK FOR", text: "Until golden brown" });
    expect(v.timer).toEqual({
      timerId: null,
      state: "idle",
      // The timer starts at the low end of what cooks usually take (GC-7).
      clock: "7:00",
      fraction: 0,
      // 8–10 min as written, × 0.45^0.5.
      range: "5–7 min at this size",
      learned: "Usually 7–9 min at this size · 23 cooks",
      handsOff: false,
      startLabel: "Start",
      pushNote: null,
    });
    expect(v.tip).toBe("Do not rush them: browner onions, deeper curry.");
    expect(v.next).toBe("Next · Add the chicken and sear it");
    expect(v.mainLabel).toBe("Done");
    expect(v.speech).toEqual(["Add the onions and a pinch of salt. Stir now and then.", "Until golden brown"]);
  });

  // RV-4 (the canvas's `RvCookStep`): the dish's name, a thin bar and "2 of 8", one heat and time chip,
  // the step in big type, what to watch for in one line, the timer chip, the lines as chips, Add amounts quiet.


  it("says each flame and sense in words, the checkpoint once", () => {
    const sear = stepScreen(goToStep(cooking(), "c-sear", NOW), NOW)!;
    expect(sear.flame).toEqual({ level: 3, label: "High flame", hint: "Stay close" });
    expect(sear.chips.map((c) => c.label)).toEqual(["450 g chicken"]);
    expect(sear.timer!.range).toBe("2 min at this size");
    const yogurt = stepScreen(goToStep(cooking(), "c-yogurt", NOW), NOW)!;
    expect(yogurt.checkpoint).toEqual({ sense: "smell", word: "SMELL FOR", text: "Until the raw smell goes" });
    // The yogurt isn't in your pantries: its chip still ticks (RV-16: it went in, from outside), never charged.
    expect(yogurt.chips).toEqual([
      { key: "r:2", label: "90 g yogurt", ticked: false, tickable: true, checkLabel: "Tick Yogurt" },
      { key: "r:3", label: "½ tsp garam masala", ticked: false, tickable: true, checkLabel: "Tick Garam masala" },
    ]);
    const salt = stepScreen(goToStep(cooking(), "c-salt", NOW), NOW)!;
    expect(salt.flame).toEqual({ level: 0, label: "Flame off", hint: null });
    expect(salt.checkpoint).toEqual({ sense: "taste", word: "TASTE FOR", text: "Until the salt is right" });
    expect(speechFor({ text: "Stir", sense: null, checkpoint: "Until thick" })).toEqual(["Stir", "Until thick"]);
    expect(chipLabel({ name: "Cooking oil", qtyMilli: 15_000, unit: "tbsp" })).toBe("1 tbsp cooking oil");
  });

  it("ticks the session's own lines from its chips", () => {
    const s = tickLine(onions(), "r:1");
    expect(stepScreen(s, at(200))!.chips[0]).toMatchObject({ ticked: true, checkLabel: "Untick Onions" });
    expect(s.lines.find((l) => l.key === "r:1")!.ticked).toBe(true);
  });

  it("Done ticks it and opens the next; the last step reads Finish and opens Done", () => {
    let s = onions();
    expect(s.guide!.times["c-onions"]!.startedAt).toBe(at(90).toISOString());
    s = markStepDone(s, "c-onions", at(700));
    expect(s.guide).toMatchObject({ current: "c-sear" });
    expect(s.guide!.times["c-onions"]).toEqual({ startedAt: at(90).toISOString(), doneAt: at(700).toISOString() });
    const last = goToStep(s, "c-salt", at(800));
    expect(stepScreen(last, at(800))!).toMatchObject({ mainLabel: "Finish", next: "Next · Finish" });
    const done = markStepDone(last, "c-salt", at(900));
    expect(done.guide).toMatchObject({ screen: "done", finishedAt: at(900).toISOString() });
    // Back to the steps, and Done again, keeps what was ticked.
    const back = backToSteps(done, at(950));
    expect(back.guide).toMatchObject({ screen: "step", current: "c-salt", finishedAt: null });
    expect(back.guide!.times["c-salt"]!.doneAt).toBe(at(900).toISOString());
  });

  it("swiping (and Back) only looks: a step looked at hasn't started; Back from the first is Before you start", () => {
    let s = stepBy(cooking(), 1, at(30));
    expect(s.guide).toMatchObject({ current: "c-onions" });
    expect(s.guide!.times["c-onions"]).toBeUndefined();
    s = stepBy(stepBy(s, -1, at(40)), -1, at(41));
    expect(s.guide).toMatchObject({ screen: "prep", current: null });
    const end = goToStep(cooking(), "c-salt", NOW, "look");
    expect(stepBy(end, 1, NOW)).toBe(end);
    // A step ticked that was only looked at started when it was shown.
    const looked = markStepDone(stepBy(cooking(), 1, at(30)), "c-onions", at(400));
    expect(looked.guide!.times["c-onions"]).toEqual({ startedAt: at(30).toISOString(), doneAt: at(400).toISOString() });
  });
});

describe("hands off: Start and go on, and the timer strip (design §3.3, §3.4)", () => {
  /** At the simmer, steps 1–4 ticked. */
  const atSimmer = () =>
    ["c-oil", "c-onions", "c-sear", "c-yogurt"].reduce((s, key, i) => markStepDone(s, key, at((i + 1) * 60)), cooking());

  it("reads Start and go on; it starts the timer and opens the next step", () => {
    const v = stepScreen(atSimmer(), at(240))!;
    expect(v.timer).toMatchObject({ startLabel: "Start and go on", handsOff: true, range: "20 min at this size", clock: "20:00" });
    expect(v.waiting).toBe(false);
    const s = startAndGoOn(atSimmer(), "c-simmer", at(240));
    expect(s.guide).toMatchObject({ current: "c-coriander" });
    expect(s.guide!.timers[0]).toMatchObject({ stepKey: "c-simmer", label: "Simmer done · Chicken curry", body: "Next: Chop the coriander", endsAt: at(1440).toISOString() });
    expect(s.guide!.times["c-simmer"]!.doneAt).toBeNull();
  });



  it("rings in a banner when it ends away from its step, until dismissed or its step ticked", () => {
    let s = startAndGoOn(atSimmer(), "c-simmer", at(240));
    s = { ...s, guide: { ...s.guide!, timers: s.guide!.timers.map((t) => ({ ...t, rang: true })) } };
    expect(timerBanner(s, at(1000), "c-coriander")).toBeNull();
    expect(timerBanner(s, at(1440), "c-coriander")).toEqual({
      timerId: "t1",
      stepKey: "c-simmer",
      phase: "cook",
      title: "Simmer done · Chicken curry",
      body: "Next: Chop the coriander",
      open: "Open step 5",
    });
    expect(timerBanner(s, at(1440), "c-simmer")).toBeNull();
    expect(timerBanner(markStepDone(goToStep(s, "c-simmer", at(1450)), "c-simmer", at(1460)), at(1460), null)).toBeNull();
    expect(timerStrip(s, at(1440), "c-coriander")[0]).toMatchObject({ left: "Ready", ended: true });
  });
});

describe("Meanwhile (design §3.4)", () => {

  it("Do it on a step opens it, started now", () => {
    const s = goToStep(startTimer(cooking(), "c-oil", NOW), "c-sear", at(30));
    expect(s.guide).toMatchObject({ current: "c-sear" });
    expect(s.guide!.times["c-sear"]!.startedAt).toBe(at(30).toISOString());
  });
});

describe("whistles (design §3.4)", () => {
  const cooker = () => startCooking(longPrepDone(chooseMode(rajma(), "guided", NOW), "r-soak", NOW), at(10));


  it("Can't hear it? sets a timer for the usual time; the count goes on", () => {
    const s = startTimer(cooker(), "r-cooker", at(20), 780);
    expect(s.guide!.timers[0]).toMatchObject({ stepKey: "r-cooker", totalMs: 780_000, label: "Pressure-cook done · Rajma" });
    expect(stepScreen(s, at(80))!.whistles).toMatchObject({ help: null, helpTimer: { timerId: "t1", clock: "12:00", state: "running" } });
  });

  it("shows in the strip while the cook goes on", () => {
    const s = goToStep(countWhistle(cooker(), "r-cooker", at(400)), "r-drop", at(410));
    expect(timerStrip(s, at(410), "r-drop")).toEqual([
      { id: "w:r-cooker", stepKey: "r-cooker", phase: "cook", label: "Pressure cooker · step 1", pill: "Step 1", left: "1 of 3 whistles", ended: false },
    ]);
  });

  it("at the count, ticks the step done and opens the next, whose timer starts", () => {
    let s = startTimer(cooker(), "r-cooker", at(20), 780);
    s = countWhistle(countWhistle(countWhistle(s, "r-cooker", at(300)), "r-cooker", at(500)), "r-cooker", at(700));
    expect(s.guide!.times["r-cooker"]).toEqual({ startedAt: at(10).toISOString(), doneAt: at(700).toISOString() });
    expect(s.guide).toMatchObject({ current: "r-drop" });
    expect(s.guide!.timers.map((t) => [t.stepKey, t.endsAt])).toEqual([["r-drop", at(1300).toISOString()]]);
    expect(stepScreen(s, at(700))!.waiting).toBe(true);
  });
});

describe("Done (GuideDone, design §3.6)", () => {


});

describe("Finish posts the step log (design §5)", () => {
  const choices = { unticked: "all" as const, postTo: FLAT.orgId, halves: { [ME]: 2, [MEERA]: 2 }, roster: [MEERA, ME], meId: ME, save: false };
  const groups = [{ ...FLAT, currency: "INR", balanceMinor: 0, role: "builder" as const, memberCount: 2 }];

  it("sends each cook step's start and tick with the dish, in step order — not prep", () => {
    const s = tickPrep(cookedCurry(), "p-chop", at(5));
    const r = finishPlan(s, choices, { groups });
    if (!r.ok) throw new Error(r.problem.message);
    expect(r.plan.request.stepLog).toEqual([
      { key: "c-oil", startedAt: at(0).toISOString(), doneAt: at(90).toISOString() },
      { key: "c-onions", startedAt: at(90).toISOString(), doneAt: at(750).toISOString() },
      { key: "c-sear", startedAt: at(750).toISOString(), doneAt: at(870).toISOString() },
      { key: "c-yogurt", startedAt: at(870).toISOString(), doneAt: at(930).toISOString() },
      { key: "c-simmer", startedAt: at(930).toISOString(), doneAt: at(2160).toISOString() },
      { key: "c-coriander", startedAt: at(930).toISOString(), doneAt: at(990).toISOString() },
      { key: "c-check", startedAt: at(990).toISOString(), doneAt: at(1050).toISOString() },
      { key: "c-salt", startedAt: at(1050).toISOString(), doneAt: at(2220).toISOString() },
    ]);
    expect(r.plan.request).toMatchObject({ recipeId: CURRY_ID, recipeFactorMilli: 450, splitMode: "claims" });
  });

  it("leaves out steps not ticked, and sends none from Just tick", () => {
    const part = markStepDone(cooking(), "c-oil", at(90));
    expect(guideStepLog(part.guide)).toEqual([{ key: "c-oil", startedAt: NOW.toISOString(), doneAt: at(90).toISOString() }]);
    const tick = chooseMode(curry(), "tick", NOW);
    const r = finishPlan(tick, choices, { groups });
    if (!r.ok) throw new Error(r.problem.message);
    expect("stepLog" in r.plan.request).toBe(false);
  });
});

describe("Just tick what I use (RC-6, unchanged)", () => {
  it("is RC-6's screen: the same lines, the same Finish, nothing guided", () => {
    const tick = chooseMode(curry(), "tick", NOW);
    expect(guidedScreen(tick, true)).toBeNull();
    expect(tick.lines).toEqual(curry().lines);
    expect(tick.steps).toEqual(CURRY.steps.map((text) => ({ text, done: false })));
    const choices = { unticked: "all" as const, postTo: FLAT.orgId, halves: { [ME]: 2 }, roster: [ME], meId: ME, save: false };
    const groups = [{ ...FLAT, currency: "INR", balanceMinor: 0, role: "builder" as const, memberCount: 1 }];
    const plain = refreshTakes(sessionFromRecipe(CURRY, null, CURRY_MATCH, NOW), ITEMS);
    const a = finishPlan(tick, choices, { groups });
    const b = finishPlan(plain, choices, { groups });
    expect(a).toEqual(b);
  });

  it("takes the timers out of the session: a soak keeps pinging (the recipe page has it too), any other is cancelled", () => {
    let s = startTimer(startTimer(rajma(), "r-soak", NOW), "r-masala", NOW);
    s = { ...s, guide: { ...s.guide!, timers: s.guide!.timers.map((t, i) => ({ ...t, serverId: i === 0 ? "tmr_soak" : "tmr_masala", push: "set" as const })) } };
    const tick = chooseMode(s, "tick", at(5));
    expect(tick.guide).toMatchObject({ mode: "tick", timers: [], cancels: ["tmr_masala"] });
  });
});

describe("prod", () => {
  it("sends a prod visitor Home, as the session does; guided mode is the new frame's", () => {
    expect(frameRedirect("/cook/session", false)).toBe("/home");
    expect(frameRedirect("/cook/session", true)).toBeNull();
    expect(guidedScreen(curry(), false)).toBeNull();
    expect(guidedScreen(cooking(), false)).toBeNull();
  });
});

describe("words", () => {
  it("names a timer by the waiting its step's text says, else by the step", () => {
    expect(timerWord("Add the water, cover and simmer")).toBe("Simmer");
    expect(timerWord("Pressure-cook the rajma with 3 cups of water")).toBe("Pressure-cook");
    expect(timerWord("Let it rest, then fry")).toBe("Fry");
    expect(timerWord("Rub the chicken with salt")).toBeNull();
    const g = curry().guide!;
    expect(timerLabel(g, g.steps.find((s) => s.key === "c-oil")!, "Chicken curry")).toBe("Step 1 done · Chicken curry");
    expect(timerLabel(g, g.steps[6]!, "A very long dish name that goes on and on past the push's limit")).toHaveLength(60);
    expect(RAJMA.longPrep).toHaveLength(1);
    expect(RAJMA_MATCH.factorMilli).toBe(1000);
  });
});
