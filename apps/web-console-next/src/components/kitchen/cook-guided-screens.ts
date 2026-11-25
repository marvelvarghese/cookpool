/**
 * What step by step shows (cookpool-guided GC-5, design §3), as pure
 * view-models over the session's draft: one step (the flame, the chips, the
 * checkpoint, the timer and its learned range), waiting (the ring, whistles,
 * Meanwhile), the timer strip and banner. Since cookpool-canvas CV-9 the
 * board has no prompt, Before you start or Done, so their models went too.
 *
 * The changes are `cook-guided.ts`; the drawing `canvas-guided-ui.tsx`.
 * Dependency-free, so it is unit-testable.
 */

import { isRecipeUnit, type StepHeat, type StepSense } from "@saas/contracts/kitchen";
import { recipePlanHref } from "./guided-steps";
import {
  amountText,
  tickable,
  type CookSession,
  type SessionLine,
} from "./cook-session";
import type { CookGuide, GuideStep, GuideTimer } from "./cook-guide-draft";
import {
  clockText,
  cookSteps,
  durationText,
  estimateSeconds,
  factorOf,
  isDone,
  isFinalStep,
  learnedText,
  prepSteps,
  rangeText,
  stepOf,
  timeAtSize,
  timerFraction,
  timerLeftMs,
  timerName,
  timerOfStep,
  timerSecondsOf,
  timerState,
  whistleHelpSeconds,
  type TimerState,
} from "./cook-guided";

// ── Pieces every step screen has ──────────────────────────────────

export const FLAME_WORDS = ["Flame off", "Low flame", "Medium flame", "High flame"] as const;

export interface FlameView {
  /** 0 off, 1–3 flames. */
  level: StepHeat;
  /** "Medium flame". */
  label: string;
  /** "Stay close" on a high flame. */
  hint: string | null;
}

/** The flame card: one to three flames and their words; none when the step says no flame. */
export function flameView(heat: StepHeat | null): FlameView | null {
  if (heat === null || heat < 0 || heat > 3) return null;
  return { level: heat, label: FLAME_WORDS[heat], hint: heat === 3 ? "Stay close" : null };
}

/** The checkpoint's word above it, by its sense ("LOOK FOR"). */
export const SENSE_WORDS: Readonly<Record<StepSense, string>> = {
  look: "LOOK FOR",
  smell: "SMELL FOR",
  sound: "LISTEN FOR",
  feel: "FEEL FOR",
  taste: "TASTE FOR",
};

export interface CheckpointView {
  sense: StepSense | null;
  /** "LOOK FOR"; "WATCH FOR" when no sense is said. */
  word: string;
  /** "Until golden brown". */
  text: string;
}

/** "golden brown" → "Until golden brown" (once: an author's "Until…" stays as it is). */
export function checkpointText(checkpoint: string): string {
  const t = checkpoint.trim();
  return /^until\b/i.test(t) ? t[0]!.toUpperCase() + t.slice(1) : `Until ${t}`;
}

export function checkpointView(step: Pick<GuideStep, "sense" | "checkpoint">): CheckpointView | null {
  if (!step.checkpoint || !step.checkpoint.trim()) return null;
  return { sense: step.sense, word: step.sense ? SENSE_WORDS[step.sense] : "WATCH FOR", text: checkpointText(step.checkpoint) };
}

/** What read aloud says (design §3.7): the step, then its checkpoint. */
export function speechFor(step: Pick<GuideStep, "text" | "sense" | "checkpoint">): string[] {
  const cp = checkpointView(step);
  return [step.text.trim(), cp ? cp.text : null].filter((x): x is string => !!x);
}

export interface StepChipView {
  /** The session line it ticks: `r:<position>`. */
  key: string;
  /** "1½ onions", "450 g chicken", "Salt". */
  label: string;
  ticked: boolean;
  tickable: boolean;
  checkLabel: string;
}

/** A line's chip: its amount and name in a few words, as scaled for the session. */
export function chipLabel(line: Pick<SessionLine, "name" | "qtyMilli" | "unit">): string {
  if (line.qtyMilli === null || line.unit === null) return line.name;
  const amount = amountText(line.qtyMilli, line.unit);
  // A count word says what it is ("1½ onions"); a unit needs the name ("450 g chicken").
  return isRecipeUnit(line.unit) ? `${amount} ${line.name.toLowerCase()}` : amount;
}

/** The lines a step uses, as chips that tick the session's own lines (design §1: never written into the text). */
export function stepChips(s: CookSession, step: Pick<GuideStep, "lines">): StepChipView[] {
  const out: StepChipView[] = [];
  for (const position of step.lines) {
    const line = s.lines.find((l) => l.recipeLine === position && l.key === `r:${position}`);
    if (!line) continue;
    out.push({
      key: line.key,
      label: chipLabel(line),
      ticked: line.ticked,
      tickable: tickable(line),
      checkLabel: `${line.ticked ? "Untick" : "Tick"} ${line.name}`,
    });
  }
  return out;
}

export interface TimerCardView {
  /** The step's timer, once started. */
  timerId: string | null;
  state: "idle" | TimerState;
  /** "8:00" before it starts, what is left while it runs, "Done" at the end. */
  clock: string;
  /** How far round the ring is. */
  fraction: number;
  /** "8–10 min at this size", "20 min" (×1). */
  range: string;
  /** "Usually 7–9 min at this size · 23 cooks" (GC-7); null until learned. */
  learned: string | null;
  handsOff: boolean;
  /** "Start", or "Start and go on" for a hands-off step. */
  startLabel: string;
  /** Why it won't reach a locked phone, when it won't. */
  pushNote: string | null;
}

/** Why a timer rings only in the page, in words; null when its push is set or on its way. */
export function pushNoteText(t: GuideTimer | null): string | null {
  if (!t || t.push !== "here") return null;
  if (t.pushNote === "too_many") return "Rings here only: 10 timers are set already";
  if (t.pushNote === "failed") return "Rings here only: it couldn't be set on the server";
  return null;
}

function rangeAtText(range: { minSeconds: number; maxSeconds: number }, factorMilli: number): string {
  return factorMilli === 1000 ? rangeText(range) : `${rangeText(range)} at this size`;
}

/** The timer card for a timed step (not a whistle step, not untimed). */
export function timerCard(s: CookSession, step: GuideStep, now: Date): TimerCardView | null {
  const g = s.guide;
  const f = factorOf(s);
  const at = timeAtSize(step, f);
  const seconds = timerSecondsOf(step, f);
  if (!g || !at || !("minSeconds" in at) || seconds === null) return null;
  const t = timerOfStep(g, step.key);
  const state = t ? timerState(t, now) : "idle";
  return {
    timerId: t?.id ?? null,
    state,
    clock: !t ? clockText(seconds * 1000) : state === "ended" ? "Done" : clockText(timerLeftMs(t, now)),
    fraction: t ? timerFraction(t, now) : 0,
    range: rangeAtText(at, f),
    learned: learnedText(step),
    handsOff: step.handsOff,
    startLabel: step.handsOff ? "Start and go on" : "Start",
    pushNote: pushNoteText(t),
  };
}

export interface WhistleView {
  count: number;
  of: number;
  /** "1 of 3 whistles". */
  label: string;
  /** One per whistle: counted or not. */
  circles: boolean[];
  /** "Can't hear it? Ping me at about 12 min", when cooks' times say when (GC-7). */
  help: { label: string; seconds: number } | null;
  /** That ping's timer, once set. */
  helpTimer: { timerId: string; clock: string; state: TimerState } | null;
}

export function whistleView(s: CookSession, step: GuideStep, now: Date): WhistleView | null {
  const g = s.guide;
  if (!g || step.whistles === null) return null;
  const count = Math.min(step.whistles, g.whistles[step.key] ?? 0);
  const helpSeconds = whistleHelpSeconds(step);
  const t = timerOfStep(g, step.key);
  return {
    count,
    of: step.whistles,
    label: `${count} of ${step.whistles} ${step.whistles === 1 ? "whistle" : "whistles"}`,
    circles: Array.from({ length: step.whistles }, (_, i) => i < count),
    help: helpSeconds !== null && !t ? { label: `Can't hear it? Ping me at about ${durationText(helpSeconds)}`, seconds: helpSeconds } : null,
    helpTimer: t ? { timerId: t.id, clock: timerState(t, now) === "ended" ? "Done" : clockText(timerLeftMs(t, now)), state: timerState(t, now) } : null,
  };
}

// ── The timer strip and the banner ────────────────────────────────

export interface StripItem {
  /** The timer's id, or `w:<step>` for a cooker counting whistles. */
  id: string;
  stepKey: string;
  phase: "prep" | "cook";
  /** "Simmer · step 6", "Rest · prep", "Pressure cooker · step 2". */
  label: string;
  /** The pill's own words (RV-25, `RvCookStep`): "Step 6", or the prep timer's name ("Rest"). */
  pill: string;
  /** "12:04", "Paused · 4:59", "Ready", "1 of 3 whistles". */
  left: string;
  ended: boolean;
}

function stepNumber(g: CookGuide, key: string): number {
  return cookSteps(g).findIndex((s) => s.key === key) + 1;
}

/**
 * The timer strip (design §3.3): every running timer but the shown step's
 * own, soonest first, and a cooker counting whistles that the cook went on
 * from. Tapping one opens its step.
 */
export function timerStrip(s: CookSession, now: Date, shownStep: string | null): StripItem[] {
  const g = s.guide;
  if (!g) return [];
  const items: (StripItem & { order: number })[] = [];
  for (const t of g.timers) {
    if (t.stepKey === shownStep) continue;
    const step = stepOf(g, t.stepKey);
    if (!step || isDone(g, step.key)) continue;
    const state = timerState(t, now);
    const where = step.phase === "prep" ? "prep" : `step ${stepNumber(g, step.key)}`;
    items.push({
      id: t.id,
      stepKey: step.key,
      phase: step.phase,
      label: `${timerName(g, step)} · ${where}`,
      pill: step.phase === "prep" ? timerName(g, step) : `Step ${stepNumber(g, step.key)}`,
      left: state === "ended" ? "Ready" : state === "paused" ? `Paused · ${clockText(timerLeftMs(t, now))}` : clockText(timerLeftMs(t, now)),
      ended: state === "ended",
      order: state === "paused" ? Number.MAX_SAFE_INTEGER : timerLeftMs(t, now),
    });
  }
  for (const step of cookSteps(g)) {
    if (step.whistles === null || step.key === shownStep || isDone(g, step.key) || !g.times[step.key]?.startedAt) continue;
    if (timerOfStep(g, step.key)) continue;
    const count = Math.min(step.whistles, g.whistles[step.key] ?? 0);
    items.push({
      id: `w:${step.key}`,
      stepKey: step.key,
      phase: "cook",
      label: `Pressure cooker · step ${stepNumber(g, step.key)}`,
      pill: `Step ${stepNumber(g, step.key)}`,
      left: `${count} of ${step.whistles} ${step.whistles === 1 ? "whistle" : "whistles"}`,
      ended: false,
      order: Number.MAX_SAFE_INTEGER - 1,
    });
  }
  return items.sort((a, b) => a.order - b.order).map(({ order: _order, ...item }) => item);
}

export interface TimerBanner {
  timerId: string;
  stepKey: string;
  phase: "prep" | "cook";
  /** "Simmer done · Chicken curry". */
  title: string;
  /** "Next: Cut the thickest piece open". */
  body: string;
  /** "Open step 6", "Open Before you start". */
  open: string;
}

/**
 * The banner a timer that ended in the page shows (design §3.7), until it
 * is dismissed or its step ticked: the latest to end first. Not while that
 * step is the one shown — its own card says Done.
 */
export function timerBanner(s: CookSession, now: Date, shownStep: string | null): TimerBanner | null {
  const g = s.guide;
  if (!g) return null;
  const ended = g.timers
    .filter((t) => t.rang && !t.seen && t.stepKey !== shownStep && timerState(t, now) === "ended" && !isDone(g, t.stepKey))
    .sort((a, b) => Date.parse(b.endsAt!) - Date.parse(a.endsAt!));
  const t = ended[0];
  const step = t ? stepOf(g, t.stepKey) : null;
  if (!t || !step) return null;
  return {
    timerId: t.id,
    stepKey: step.key,
    phase: step.phase,
    title: t.label,
    body: t.body,
    open: step.phase === "prep" ? "Open Before you start" : `Open step ${stepNumber(g, step.key)}`,
  };
}

// ── One step (GuideStep) and waiting (GuideWait) ──────────────────

export type SegmentState = "done" | "current" | "running" | "todo";

export interface MeanwhileItem {
  kind: "prep" | "step";
  key: string;
  text: string;
  /** "Prep · 2 min", "Step 7 · 1 min" (RV-25). */
  sub: string;
  done: boolean;
}

export interface StepScreenView {
  key: string;
  /** 1-based. */
  number: number;
  of: number;
  /** "STEP 3 OF 8 · 14 MIN IN". */
  header: string;
  /** The dish's name, over the step (RV-4); "Cooking" for one with none. */
  title: string;
  /** "3 of 8", beside the progress bar (RV-4). */
  countText: string;
  /** "Step 3 of 8". */
  progressLabel: string;
  segments: SegmentState[];
  text: string;
  flame: FlameView | null;
  chips: StepChipView[];
  checkpoint: CheckpointView | null;
  timer: TimerCardView | null;
  whistles: WhistleView | null;
  tip: string | null;
  /** "Next · Add the ginger-garlic paste", "Next · Finish". */
  next: string;
  /** "Done", or "Finish" on the last step (or once every other one is ticked). */
  mainLabel: string;
  /** Ticked already. */
  done: boolean;
  /** It shows as waiting (GuideWait): a hands-off step with its timer set, or a pressure cooker counting whistles. */
  waiting: boolean;
  /** Read aloud's words. */
  speech: string[];
  /** The plan (GC-6's `/recipes/<id>/plan?f=`); null for a blank session. */
  planHref: string | null;
}

/** GC-6's plan (`/recipes/<id>/plan?f=`), at the session's size, by GC-6's own link. */
export function planHref(s: Pick<CookSession, "recipeId" | "factorMilli">): string | null {
  if (!s.recipeId) return null;
  return recipePlanHref(s.recipeId, factorOf(s));
}

/** Whole minutes since the cooking started: "14 MIN IN". */
export function minutesIn(g: CookGuide, now: Date): number {
  const t = g.cookStartedAt ? Date.parse(g.cookStartedAt) : Number.NaN;
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now.getTime() - t) / 60_000));
}

/** The step shown (design §3.3); null when the guide is not on a step. */
export function stepScreen(s: CookSession, now: Date): StepScreenView | null {
  const g = s.guide;
  if (!g || g.screen !== "step") return null;
  const cook = cookSteps(g);
  const i = cook.findIndex((st) => st.key === g.current);
  const step = cook[i];
  if (!step) return null;
  const t = timerOfStep(g, step.key);
  const segments = cook.map((st): SegmentState => {
    if (isDone(g, st.key)) return "done";
    if (st.key === step.key) return "current";
    if (timerOfStep(g, st.key) || (st.whistles !== null && g.times[st.key]?.startedAt)) return "running";
    return "todo";
  });
  const next = cook[i + 1];
  const done = isDone(g, step.key);
  return {
    key: step.key,
    number: i + 1,
    of: cook.length,
    header: `STEP ${i + 1} OF ${cook.length} · ${minutesIn(g, now)} MIN IN`,
    title: s.name.trim() || "Cooking",
    countText: `${i + 1} of ${cook.length}`,
    progressLabel: `Step ${i + 1} of ${cook.length}`,
    segments,
    text: step.text,
    flame: flameView(step.heat),
    chips: stepChips(s, step),
    checkpoint: checkpointView(step),
    timer: timerCard(s, step, now),
    whistles: whistleView(s, step, now),
    tip: step.tip && step.tip.trim() ? step.tip.trim() : null,
    next: `Next · ${next ? next.text : "Finish"}`,
    mainLabel: isFinalStep(g, step.key) ? "Finish" : "Done",
    done,
    waiting: !done && ((step.handsOff && t !== null) || step.whistles !== null),
    speech: speechFor(step),
    planHref: planHref(s),
  };
}

/**
 * Meanwhile (design §3.4): prep not ticked yet, then the steps after this
 * one up to the next hands-off step, each with Do it.
 */
export function meanwhile(s: CookSession, key: string): MeanwhileItem[] {
  const g = s.guide;
  if (!g) return [];
  const f = factorOf(s);
  const prep: MeanwhileItem[] = prepSteps(g)
    .filter((st) => !isDone(g, st.key))
    .map((st) => ({ kind: "prep", key: st.key, text: st.text, sub: `Prep · ${durationText(estimateSeconds(st, f))}`, done: false }));
  const cook = cookSteps(g);
  const i = cook.findIndex((st) => st.key === key);
  const after: MeanwhileItem[] = [];
  for (const st of cook.slice(i + 1)) {
    if (st.handsOff) break;
    if (isDone(g, st.key)) continue;
    after.push({ kind: "step", key: st.key, text: st.text, sub: `Step ${cook.indexOf(st) + 1} · ${durationText(estimateSeconds(st, f))}`, done: false });
  }
  return [...prep, ...after];
}

export interface WaitScreenView {
  /** "STEP 6 OF 8 · HANDS OFF", "STEP 2 OF 7 · PRESSURE COOKER". */
  header: string;
  /** The big ring, for a timed step. */
  ring: { timerId: string; clock: string; sub: string; fraction: number; state: TimerState } | null;
  /** "We'll ping you when it's done". */
  pingLine: string;
  meanwhile: MeanwhileItem[];
  /** "Go on to step 7 · the timer keeps running"; null when no step is left after it. */
  goOn: { key: string; label: string } | null;
}

/** Waiting's own parts (design §3.4), for a step the step view says is waiting. */
export function waitScreen(s: CookSession, view: StepScreenView, now: Date): WaitScreenView | null {
  const g = s.guide;
  const step = g ? stepOf(g, view.key) : null;
  if (!g || !step || !view.waiting) return null;
  const t = step.whistles === null ? timerOfStep(g, step.key) : null;
  const state = t ? timerState(t, now) : null;
  const cook = cookSteps(g);
  const i = cook.findIndex((st) => st.key === step.key);
  const open = cook.slice(i + 1).find((st) => !isDone(g, st.key)) ?? null;
  const keeps = step.whistles !== null ? "the cooker keeps going" : "the timer keeps running";
  return {
    header: `STEP ${view.number} OF ${view.of} · ${step.whistles !== null ? "PRESSURE COOKER" : "HANDS OFF"}`,
    ring:
      t && state
        ? {
            timerId: t.id,
            clock: state === "ended" ? "Done" : clockText(timerLeftMs(t, now)),
            sub: state === "ended" ? (view.checkpoint?.text ?? "Time's up") : state === "paused" ? "Paused" : `of ${clockText(t.totalMs)}`,
            fraction: timerFraction(t, now),
            state,
          }
        : null,
    pingLine: step.whistles !== null ? "Count each whistle as you hear it" : "We'll ping you when it's done",
    meanwhile: meanwhile(s, step.key),
    goOn: open && state !== "ended" ? { key: open.key, label: `Go on to step ${cook.indexOf(open) + 1} · ${keeps}` } : null,
  };
}
