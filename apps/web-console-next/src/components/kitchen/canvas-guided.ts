import type { CookSession } from "./cook-session";
import { meanwhile, type MeanwhileItem, type StepScreenView, type WaitScreenView } from "./cook-guided-screens";
import { foodIconFor, type FoodIconName } from "./food-icons";

/**
 * Step by step as the Guided board draws it (cookpool-canvas CV-9): the
 * words and what each button does, from the step's view-model
 * (`cook-guided-screens.ts`), so they are tested. `canvas-guided-ui.tsx`
 * draws them; `cook-guided-screen.tsx` holds the draft and the clock.
 */

/** The timer card's button: what it says and does. */
export type TimerAction = "start" | "pause" | "resume" | "plus" | "whistle";

export interface TimerPanel {
  /** "Timer running", "Timer paused", "Time's up", "8 min timer"; "1 of 3 whistles". */
  title: string;
  /** "Until soft, about 8 min". */
  sub: string;
  /** In the ring: "5:12", "Done", "1/3". */
  clock: string;
  /** How far round the ring is, 0–1. */
  fraction: number;
  button: { label: string; action: TimerAction };
  timerId: string | null;
}

function aboutText(checkpoint: string | null | undefined, range: string): string {
  const about = range.replace(/ at this size$/, "");
  return checkpoint ? `${checkpoint}, about ${about}` : `About ${about}`;
}

/** The timer card for a timed step or a pressure cooker's whistles; null for an untimed step. */
export function timerPanel(view: Pick<StepScreenView, "timer" | "whistles" | "checkpoint">, wait: Pick<WaitScreenView, "pingLine"> | null): TimerPanel | null {
  const check = view.checkpoint?.text ?? null;
  if (view.whistles) {
    const w = view.whistles;
    return {
      title: w.label,
      sub: check ?? wait?.pingLine ?? "Count each whistle as you hear it",
      clock: `${w.count}/${w.of}`,
      fraction: w.of > 0 ? w.count / w.of : 0,
      button: { label: "Whistle", action: "whistle" },
      timerId: w.helpTimer?.timerId ?? null,
    };
  }
  const t = view.timer;
  if (!t) return null;
  const sub = t.pushNote ?? aboutText(check, t.range);
  switch (t.state) {
    case "idle":
      return { title: t.handsOff ? "Hands off" : "Timer", sub, clock: t.clock, fraction: 0, button: { label: t.startLabel, action: "start" }, timerId: null };
    case "running":
      return { title: "Timer running", sub, clock: t.clock, fraction: t.fraction, button: { label: "Pause", action: "pause" }, timerId: t.timerId };
    case "paused":
      return { title: "Timer paused", sub, clock: t.clock, fraction: t.fraction, button: { label: "Resume", action: "resume" }, timerId: t.timerId };
    case "ended":
      return { title: "Time's up", sub: check ?? sub, clock: t.clock, fraction: 1, button: { label: "+1 min", action: "plus" }, timerId: t.timerId };
  }
}

/** Meanwhile (the board's amber card): the first thing to do while this step cooks on its own; null while it needs you. */
export function meanwhileNow(s: CookSession, view: Pick<StepScreenView, "key" | "timer" | "whistles">, wait: Pick<WaitScreenView, "meanwhile"> | null): MeanwhileItem | null {
  const busy = wait !== null || view.whistles !== null || view.timer?.state === "running" || view.timer?.state === "paused";
  if (!busy) return null;
  return (wait?.meanwhile ?? meanwhile(s, view.key))[0] ?? null;
}

/** The step's icons: one food tile per line it uses ("Onion", "Tomato", "Ghee"). */
export function stepIcons(s: Pick<CookSession, "lines">, view: Pick<StepScreenView, "chips">): { key: string; name: string; icon: FoodIconName }[] {
  return view.chips.map((c) => {
    const name = s.lines.find((l) => l.key === c.key)?.name ?? c.label;
    return { key: c.key, name, icon: foodIconFor(name) };
  });
}

/** What Next does: go on to the next step while this one cooks on (a hands-off timer), or tick it; Finish on the last. */
export function nextMove(view: Pick<StepScreenView, "mainLabel">, wait: Pick<WaitScreenView, "goOn"> | null): { label: string; go: { kind: "goOn"; key: string } | { kind: "done" } | { kind: "finish" } } {
  if (wait?.goOn) return { label: "Next step", go: { kind: "goOn", key: wait.goOn.key } };
  if (view.mainLabel === "Finish") return { label: "Finish", go: { kind: "finish" } };
  return { label: "Next step", go: { kind: "done" } };
}
