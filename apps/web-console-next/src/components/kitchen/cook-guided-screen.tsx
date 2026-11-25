"use client";

import * as React from "react";
import { SETTLE_EASE, SETTLE_MS, listenForDrags, prefersReducedMotion, type ElementLike } from "@/lib/gestures";
import { cookSessions } from "@/lib/cook-session-store";
import { readLongPrep, writeLongPrep } from "@/lib/long-prep-store";
import { useToast } from "@/components/ui/toast";
import { useBack } from "./back-ui";
import { useFreshTakes } from "./cook-session-data";
import { useSessionAsks } from "./ask-data";
import type { CookSession } from "./cook-session";
import {
  addMinute,
  chooseMode,
  cookSteps,
  countWhistle,
  goToStep,
  guidedScreen,
  longPrepMarks,
  markStepDone,
  pauseTimer,
  resumeTimer,
  seeTimer,
  setTimesSaved,
  startAndGoOn,
  startCooking,
  startTimer,
  stepBy,
  tickPrep,
  todaysStepTimes,
  writtenStepTimes,
} from "./cook-guided";
import { stepScreen, timerBanner, timerStrip, waitScreen, type StripItem } from "./cook-guided-screens";
import { primeBell, readAloud, stepSwipeGoes, stepSwipeRule, stopReading } from "./cook-guided-device";
import { useGuideTimers, usePageVisible, useSaveStepTimes, useScreenLock } from "./cook-guided-data";
import { meanwhileNow, nextMove, stepIcons, timerPanel } from "./canvas-guided";
import { CanvasStep, QuietLine, TimerBannerCard, TimerStrip } from "./canvas-guided-ui";
import { useNow } from "./cook-session-ui";

/**
 * Step by step (cookpool-guided GC-5), exactly the Guided board since
 * cookpool-canvas CV-9, at `/cook/session` for a recipe with steps: one
 * step at a time — the progress, the step with the food it uses, the timer
 * with its one button, Meanwhile, Back and Next step.
 *
 * Start step by step goes straight to the first step (the board has no
 * prompt or Before you start: long prep is the recipe page's, and prep
 * waits in Meanwhile). Finish on the last step hands the session to the
 * dish page (CV-7's `CanvasCook`), where posting lands on the dish with
 * the board's toast (CV-8); "Cook without the steps" goes there at once.
 *
 * Every change is the pure draft's (`cook-guided.ts`), written back at once,
 * so it survives a reload and follows the cook across tabs. The clock ticks
 * each second; the server timers follow the session's own; the screen stays
 * on while it shows. It is the new frame's, as the session is.
 */
export function GuidedCook({ meId, session }: { meId: string; session: CookSession }) {
  const minimize = useBack();
  const now = useNow(1000);
  const visible = usePageVisible();
  const { toast } = useToast();
  const save = React.useCallback((change: (s: CookSession) => CookSession) => cookSessions.update(meId, change), [meId]);
  const at = () => new Date();
  const screen = guidedScreen(session, true) ?? "prompt";
  const g = session.guide!;

  useFreshTakes(session, save);
  // Ask before use (cookpool-pantry PN-9): lines the cook must ask for ask, as RC-6's do.
  useSessionAsks(session, save);
  useGuideTimers(meId, session, now, visible);
  useScreenLock(screen === "step" && g.screenOn && visible);
  const saveTimes = useSaveStepTimes();
  const [savingTimes, setSavingTimes] = React.useState(false);

  // The board has no prompt, Before you start or Done: the first step at once, and the dish page at the end.
  React.useEffect(() => {
    if (screen === "prompt") save((s) => startCooking(chooseMode(s, "guided", new Date()), new Date()));
    else if (screen === "prep") save((s) => startCooking(s, new Date()));
    else if (screen === "done") save((s) => chooseMode(s, "tick", new Date()));
  }, [screen, save]);

  // The recipe page's long prep (GC-6) agrees with this session's: done, or the soak and its timer.
  const marks = longPrepMarks(session);
  const marksKey = JSON.stringify(marks);
  React.useEffect(() => {
    const memory = readLongPrep();
    const changed = Object.entries(marks).filter(([key, mark]) => JSON.stringify(memory[key]) !== JSON.stringify(mark));
    if (changed.length > 0) writeLongPrep({ ...memory, ...Object.fromEntries(changed) });
    // `marks` is new each render; its text says when it changed.
  }, [marksKey]);

  // A new step stops what was being read of the last one.
  React.useEffect(() => stopReading, [g.current, screen]);

  // Swipe between steps (design §3.3), on PW-7's gestures: the step follows the finger a little, and moves on letting go far enough.
  const surface = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = surface.current;
    if (!el || screen !== "step") return;
    const still = prefersReducedMotion();
    return listenForDrags(el, {
      begin: (start, target) => stepSwipeRule(start, target, el as unknown as ElementLike),
      move(dx) {
        if (still) return;
        el.style.transition = "none";
        el.style.transform = `translate3d(${Math.round(dx * 0.35)}px, 0, 0)`;
      },
      end(drag, cancelled) {
        el.style.transition = still ? "" : `transform ${SETTLE_MS}ms ${SETTLE_EASE}`;
        el.style.transform = "";
        if (cancelled) return;
        const d = stepSwipeGoes(drag.dx, el.clientWidth || window.innerWidth, drag.vx);
        if (d !== 0) save((s) => stepBy(s, d, new Date()));
      },
    });
  }, [screen, save]);

  const view = screen === "step" ? stepScreen(session, now) : null;
  if (!view) return <div ref={surface} aria-busy className="min-h-dvh" />;

  const key = view.key;
  const wait = waitScreen(session, view, now);
  const panel = timerPanel(view, wait);
  const doing = meanwhileNow(session, view, wait);
  const move = nextMove(view, wait);

  // A prep timer has no step of its own here: it rings, and Meanwhile ticks it.
  const openStrip = (item: Pick<StripItem, "phase" | "stepKey">) => save((s) => (item.phase === "prep" ? s : goToStep(s, item.stepKey, at(), "go")));
  const banner = timerBanner(session, now, key);
  const strip = timerStrip(session, now, key);

  const onTimer = () => {
    if (!panel) return;
    const id = panel.timerId;
    switch (panel.button.action) {
      case "start":
        primeBell();
        return save((s) => (view.timer?.handsOff ? startAndGoOn(s, key, at()) : startTimer(s, key, at())));
      case "pause":
        return id ? save((s) => pauseTimer(s, id, at())) : undefined;
      case "resume":
        primeBell();
        return id ? save((s) => resumeTimer(s, id, at())) : undefined;
      case "plus":
        return id ? save((s) => addMinute(s, id, at())) : undefined;
      case "whistle":
        primeBell();
        return save((s) => countWhistle(s, key, at()));
    }
  };

  const onNext = () => {
    const go = move.go;
    if (go.kind === "goOn") return save((s) => goToStep(s, go.key, at(), "go"));
    if (go.kind === "done") return save((s) => markStepDone(s, key, at()));
    // Finish: the dish page, to say how much and post (CV-7, CV-8).
    stopReading();
    save((s) => chooseMode(markStepDone(s, key, at()), "tick", at()));
  };

  const last = view.mainLabel === "Finish" && session.recipeId !== null;
  const today = last && !g.timesSaved ? todaysStepTimes(session) : null;
  const useTimes = async (on: boolean) => {
    if (!session.recipeId || savingTimes) return;
    const t = todaysStepTimes(session);
    const body = on ? t : t ? writtenStepTimes(session, t.steps.map((st) => st.key)) : null;
    if (!body) return;
    setSavingTimes(true);
    const r = await saveTimes(session.recipeId, body);
    setSavingTimes(false);
    if (r.ok) {
      save((s) => setTimesSaved(s, on));
      toast({ kind: "success", title: on ? "Next time reads today's times" : "Your recipe's times are back" });
    } else {
      toast({ kind: "warning", title: "The times weren't saved", description: r.error.message });
    }
  };

  const help = view.whistles?.help ?? null;
  return (
    <div ref={surface} className="touch-pan-y">
      <CanvasStep
        title={view.title}
        number={view.number}
        of={view.of}
        segments={view.segments}
        text={view.text}
        icons={stepIcons(session, view)}
        flame={view.flame?.label ?? null}
        tip={view.tip}
        timer={panel}
        meanwhile={
          doing
            ? { text: doing.text, onDo: () => save((s) => (doing.kind === "prep" ? tickPrep(s, doing.key, at()) : goToStep(s, doing.key, at(), "go"))) }
            : null
        }
        nextLabel={move.label}
        onBack={() => (view.number <= 1 ? minimize() : save((s) => stepBy(s, -1, at())))}
        onNext={onNext}
        onTimer={onTimer}
        onReadAloud={() => void readAloud(view.speech)}
        banner={
          banner ? (
            <TimerBannerCard
              banner={banner}
              onOpen={() => {
                save((s) => seeTimer(s, banner.timerId));
                openStrip(banner);
              }}
              onDismiss={() => save((s) => seeTimer(s, banner.timerId))}
            />
          ) : null
        }
        strip={<TimerStrip items={strip} onOpen={openStrip} />}
        steps={cookSteps(g).map((st, i) => ({ key: st.key, text: st.text, state: view.segments[i] ?? "todo" }))}
        onPick={(k) => save((s) => goToStep(s, k, at(), "go"))}
        quiet={
          <div className="flex flex-col items-center">
            {help ? (
              <QuietLine
                onClick={() => {
                  primeBell();
                  save((s) => startTimer(s, key, at(), help.seconds));
                }}
              >
                {help.label}
              </QuietLine>
            ) : null}
            {today ? <QuietLine onClick={() => void useTimes(true)}>Next time, use today&apos;s times</QuietLine> : null}
            {last && g.timesSaved ? <QuietLine onClick={() => void useTimes(false)}>Keep the recipe&apos;s own times</QuietLine> : null}
            <QuietLine onClick={() => save((s) => chooseMode(s, "tick", at()))}>Cook without the steps</QuietLine>
          </div>
        }
      />
    </div>
  );
}
