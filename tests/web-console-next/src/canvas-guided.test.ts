import * as React from "react";
import { existsSync, readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { chooseMode, guidedScreen, markStepDone, pauseTimer, startAndGoOn, startCooking, startTimer } from "@web-console-next/components/kitchen/cook-guided";
import { stepScreen, waitScreen } from "@web-console-next/components/kitchen/cook-guided-screens";
import { meanwhileNow, nextMove, stepIcons, timerPanel } from "@web-console-next/components/kitchen/canvas-guided";
import { CanvasStep } from "@web-console-next/components/kitchen/canvas-guided-ui";
import { NOW, at, curry } from "./kitchen-cook-guided-fixtures";

// cookpool-canvas CV-9: step by step, exactly the Guided board.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const none = () => undefined;

const cooking = () => startCooking(chooseMode(curry(), "guided", NOW), NOW);
const onions = () => markStepDone(cooking(), "c-oil", at(90));
const simmer = () => {
  let s = cooking();
  for (const [i, key] of ["c-oil", "c-onions", "c-sear", "c-yogurt"].entries()) s = markStepDone(s, key, at((i + 1) * 60));
  return startAndGoOn(s, "c-simmer", at(240));
};

describe("the step's parts", () => {
  it("draws the food the step uses as its icons", () => {
    const s = onions();
    expect(stepIcons(s, stepScreen(s, at(100))!).map((i) => i.name)).toEqual(["Onions", "Salt"]);
  });

  it("says the timer as the board does: Timer running · Until …, about 8–10 min · Pause; Resume once paused; +1 min at the end", () => {
    const s = startTimer(onions(), "c-onions", at(100));
    const running = timerPanel(stepScreen(s, at(160))!, null)!;
    expect(running).toMatchObject({ title: "Timer running", button: { label: "Pause", action: "pause" } });
    expect(running.sub).toMatch(/^Until golden brown, about /);
    const paused = pauseTimer(s, s.guide!.timers[0]!.id, at(160));
    expect(timerPanel(stepScreen(paused, at(170))!, null)).toMatchObject({ title: "Timer paused", button: { label: "Resume" } });
    expect(timerPanel(stepScreen(s, at(100 + 3600))!, null)).toMatchObject({ title: "Time's up", clock: "Done", button: { label: "+1 min", action: "plus" } });
  });

  it("has no timer card for an untimed step", () => {
    let s = cooking();
    for (const key of ["c-oil", "c-onions", "c-sear"]) s = markStepDone(s, key, at(60));
    expect(timerPanel(stepScreen(s, at(70))!, null)).toBeNull();
  });

  it("shows Meanwhile while a step cooks on its own, and Next goes on with the timer running", () => {
    const s = simmer();
    const v = stepScreen({ ...s, guide: { ...s.guide!, current: "c-simmer", screen: "step" } }, at(300))!;
    const w = waitScreen(s, v, at(300));
    expect(meanwhileNow(s, v, w)?.text).toBeTruthy();
    expect(nextMove(v, w)).toMatchObject({ label: "Next step", go: { kind: "goOn" } });
    const first = stepScreen(cooking(), NOW)!;
    expect(meanwhileNow(cooking(), first, null)).toBeNull();
    expect(nextMove(first, null)).toEqual({ label: "Next step", go: { kind: "done" } });
    expect(nextMove({ mainLabel: "Finish" }, null)).toEqual({ label: "Finish", go: { kind: "finish" } });
  });

  it("finishing leaves step by step for the dish page (CV-7's), the step log kept", () => {
    let s = cooking();
    for (const key of ["c-oil", "c-onions", "c-sear", "c-yogurt", "c-simmer", "c-coriander", "c-check", "c-salt"]) s = markStepDone(s, key, at(60));
    expect(guidedScreen(s, true)).toBe("done");
    const tick = chooseMode(s, "tick", at(61));
    expect(guidedScreen(tick, true)).toBeNull();
    expect(Object.keys(tick.guide!.times).length).toBeGreaterThan(0);
  });
});

describe("the board", () => {
  const props = {
    title: "Dal tadka",
    number: 2,
    of: 5,
    segments: ["done", "current", "todo", "todo", "todo"] as const,
    text: "Fry the onion and tomato in ghee until soft",
    icons: [{ key: "r:1", name: "Onion", icon: "onion" as const }],
    flame: null,
    tip: null,
    timer: { title: "Timer running", sub: "Until soft, about 8 min", clock: "5:12", fraction: 0.62, button: { label: "Pause", action: "pause" as const }, timerId: "t" },
    meanwhile: { text: "Chop the coriander for the tadka", onDo: none },
    nextLabel: "Next step",
    onBack: none,
    onNext: none,
    onTimer: none,
    onReadAloud: none,
  };

  it("draws the name, Step 2 of 5, the segments, the step in 24/800, the 36 icons, the ring, Meanwhile, and Back and Next step", () => {
    const out = renderToStaticMarkup(React.createElement(CanvasStep, props));
    expect(out).toContain('uppercase tracking-wide">Dal tadka<');
    expect(out).toMatch(/>Step (<!-- -->)?2(<!-- -->)? of (<!-- -->)?5</);
    // KS-18: the step's name, progress and read-aloud stay in the fixed header; only the step scrolls.
    expect(out.indexOf('role="progressbar"')).toBeLessThan(out.indexOf('data-ks="pushed-scroller"'));
    expect(out.split("h-1.5 flex-1 rounded-full bg-emerald-500").length - 1).toBe(2);
    expect(out.split("h-1.5 flex-1 rounded-full bg-slate-200").length - 1).toBe(3);
    expect(out).toContain("font-ks-display text-[24px] font-bold leading-[1.3]");
    expect(out).toContain(">Fry the onion");
    expect(out).toContain("width:36px");
    expect(out).toContain("conic-gradient(rgb(16 185 129) 0 62%");
    expect(out).toContain(">5:12<");
    expect(out).toContain(">Timer running<");
    expect(out).toContain(">Until soft, about 8 min<");
    expect(out).toContain(">Pause<");
    expect(out).toContain("bg-amber-50");
    expect(out).toContain(">MEANWHILE<");
    expect(out).toContain("grid-cols-[1fr_2fr]");
    expect(out).toContain(">Back<");
    expect(out).toContain(">Next step<");
  });

  it("the pre-canvas guided screens and finish sheets are gone", () => {
    for (const f of ["cook-guided-ui.tsx", "cooked-finish-sheet.tsx", "cook-tick-ui.tsx"]) expect(existsSync(`${src}/components/kitchen/${f}`)).toBe(false);
    expect(read("components/kitchen/cook-finish-sheet.tsx")).not.toContain("export function FinishSheet");
    const screen = read("components/kitchen/cook-guided-screen.tsx");
    expect(screen).toContain("<CanvasStep");
    expect(screen).not.toContain("afterFinishHref");
    expect(screen).not.toContain("CookFinishSheet");
  });
});
