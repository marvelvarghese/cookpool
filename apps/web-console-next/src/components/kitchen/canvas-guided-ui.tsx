"use client";

import * as React from "react";
import { FoodIcon } from "./food-icon-ui";
import type { FoodIconName } from "./food-icons";
import type { SegmentState, StripItem, TimerBanner } from "./cook-guided-screens";
import type { TimerPanel } from "./canvas-guided";
import { CanvasBackButton } from "./canvas-recipe-views";
import { useMinWidth } from "./use-min-width";

/**
 * Step by step, exactly the Guided board (cookpool-canvas CV-9): the dish's
 * name and "Step 2 of 5", the progress in segments, the step in large type
 * with the food it uses, the timer ring with its one button, Meanwhile, and
 * Back and Next step at the foot. No reads, writes or clocks here, so it
 * renders in tests; `cook-guided-screen.tsx` holds the draft.
 */

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

export interface CanvasStepProps {
  title: string;
  number: number;
  of: number;
  segments: readonly SegmentState[];
  text: string;
  icons: readonly { key: string; name: string; icon: FoodIconName }[];
  /** "Medium flame", quietly under the icons; null for none. */
  flame: string | null;
  tip: string | null;
  timer: TimerPanel | null;
  meanwhile: { text: string; onDo: () => void } | null;
  nextLabel: string;
  onBack: () => void;
  onNext: () => void;
  onTimer: () => void;
  onReadAloud: () => void;
  /** Quiet lines under the cards: the whistle's ping, Cook without the steps, today's times. */
  quiet?: React.ReactNode;
  /** A timer that ended for another step, and the other timers running. */
  banner?: React.ReactNode;
  strip?: React.ReactNode;
  /** Desktop's list of steps (DK-7), in order; the phone shows none. */
  steps?: readonly { key: string; text: string; state: SegmentState }[];
  onPick?: (key: string) => void;
  /** From 1024px: three columns. Defaults to the window's width. */
  wide?: boolean;
}

export function CanvasStep(p: CanvasStepProps) {
  const auto = useMinWidth(1024);
  const wide = p.wide ?? auto;
  const pct = p.timer ? Math.round(Math.min(1, Math.max(0, p.timer.fraction)) * 100) : 0;
  const head = (
    <div className="flex items-center gap-3">
      <CanvasBackButton onBack={p.onBack} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-extrabold uppercase text-muted-foreground">{p.title}</div>
        <div className="cv-num text-[17px] font-extrabold">Step {p.number} of {p.of}</div>
      </div>
      <button type="button" aria-label="Read this step aloud" onClick={p.onReadAloud} className="cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /></svg>
      </button>
    </div>
  );
  const progress = (
    <div role="progressbar" aria-label={`Step ${p.number} of ${p.of}`} aria-valuemin={1} aria-valuemax={p.of} aria-valuenow={p.number} className="flex gap-1">
      {p.segments.map((s, i) => (
        <span key={i} data-segment={s} className={cx("h-1.5 flex-1 rounded-[3px]", s === "done" || s === "current" ? "bg-primary" : "bg-cp-line")} />
      ))}
    </div>
  );
  const step = (
    <div className={wide ? "rounded-[24px] bg-card px-8 py-8" : "rounded-[24px] bg-card px-5 py-[22px]"}>
      <p className={wide ? "text-[34px] font-extrabold leading-[1.3]" : "text-[24px] font-extrabold leading-[1.3]"}>{p.text}</p>
      {p.icons.length > 0 ? (
        <ul aria-label="It uses" className="mt-3.5 flex flex-wrap gap-2">
          {p.icons.map((i) => (
            <li key={i.key} title={i.name}>
              <FoodIcon name={i.icon} tile={36} size={22} />
              <span className="sr-only">{i.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {p.flame || p.tip ? (
        <p className="mt-3 text-[13px] font-semibold text-muted-foreground">{[p.flame, p.tip].filter(Boolean).join(" · ")}</p>
      ) : null}
    </div>
  );
  // Desktop (cookpool-desktop DK-7): the ring grows from 104 to 168.
  const ring = wide ? { outer: "relative flex h-[168px] w-[168px] shrink-0 items-center justify-center rounded-full", inner: "cv-num flex h-[140px] w-[140px] items-center justify-center rounded-full bg-card text-[36px] font-extrabold" } : { outer: "relative flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-full", inner: "cv-num flex h-[86px] w-[86px] items-center justify-center rounded-full bg-card text-[24px] font-extrabold" };
  const timer = p.timer ? (
    <div data-cv="timer" className={wide ? "flex items-center gap-7 rounded-[24px] bg-card p-7" : "flex items-center gap-[18px] rounded-[24px] bg-card p-5"}>
      <div
        className={ring.outer}
        style={{ background: `conic-gradient(hsl(var(--primary)) 0 ${pct}%, hsl(var(--cp-line)) ${pct}% 100%)` }}
      >
        <div role="timer" className={ring.inner}>{p.timer.clock}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-extrabold">{p.timer.title}</div>
        <div className="text-[13px] font-semibold text-muted-foreground">{p.timer.sub}</div>
        <button type="button" onClick={p.onTimer} className="cv-press mt-2.5 h-10 rounded-[14px] bg-background px-4 text-[14px] font-extrabold">{p.timer.button.label}</button>
      </div>
    </div>
  ) : null;
  const meanwhile = p.meanwhile ? (
    <button type="button" onClick={p.meanwhile.onDo} data-cv="meanwhile" className="cv-press rounded-[22px] bg-cp-soon-tint px-4 py-3.5 text-left">
      <span className="block text-[12px] font-extrabold text-cp-soon">MEANWHILE</span>
      <span className="mt-0.5 block text-[15px] font-bold">{p.meanwhile.text}</span>
    </button>
  ) : null;
  const bar = (
    <div data-toast-above="" className="sticky bottom-0 z-30 mt-auto grid grid-cols-[1fr_2fr] gap-2.5 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
      <button type="button" onClick={p.onBack} className="cv-press h-14 rounded-[18px] bg-card text-[16px] font-extrabold">Back</button>
      <button type="button" onClick={p.onNext} className="cv-press h-14 rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground">{p.nextLabel}</button>
    </div>
  );

  if (wide) {
    // Desktop (cookpool-desktop DK-7, design.md §5): the list of steps on the left, the step and timer large in the middle, Meanwhile on the right.
    return (
      <div data-cv="guided" data-desktop="" className="grid min-h-dvh grid-cols-[240px_minmax(0,1fr)_280px] items-start gap-6 bg-background px-6 py-6">
        <nav aria-label="Steps" className="sticky top-6 flex flex-col gap-1 rounded-[24px] bg-card p-2">
          {(p.steps ?? []).map((s, i) => (
            <button
              key={s.key}
              type="button"
              aria-current={s.state === "current" ? "step" : undefined}
              onClick={() => p.onPick?.(s.key)}
              className={cx("cv-press flex items-start gap-2.5 rounded-[16px] px-2.5 py-2 text-left text-[14px] font-semibold", s.state === "current" ? "bg-background" : "", s.state === "done" && "text-muted-foreground")}
            >
              <span aria-hidden="true" className={cx("cv-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold", s.state === "done" || s.state === "current" ? "bg-primary text-primary-foreground" : "bg-cp-accent-tint text-cp-accent-text")}>{i + 1}</span>
              <span className="line-clamp-2 min-w-0">{s.text}</span>
            </button>
          ))}
        </nav>
        <div className="flex min-h-[calc(100dvh-48px)] flex-col gap-4">
          {p.banner}
          {head}
          {progress}
          {p.strip}
          {step}
          {timer}
          {p.quiet}
          {bar}
        </div>
        <div className="sticky top-6 flex flex-col gap-4">{meanwhile}</div>
      </div>
    );
  }

  return (
    <div data-cv="guided" className="-mx-4 -mt-3 flex min-h-dvh flex-col bg-background sm:-mx-6">
      <div className="flex flex-col gap-4 px-5 py-4">
        {p.banner}
        {head}
        {progress}
        {p.strip}
        {step}
        {timer}
        {meanwhile}
        {p.quiet}
      </div>
      {bar}
    </div>
  );
}

/** A quiet line under the cards (13/700, the accent's ink). */
export function QuietLine({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 self-center rounded-lg px-2 text-[13px] font-bold text-cp-accent-text">
      {children}
    </button>
  );
}

/** The other steps' timers (design §3.3), each a pill that opens its step. */
export function TimerStrip({ items, onOpen }: { items: readonly StripItem[]; onOpen: (item: StripItem) => void }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Timers running" className="flex flex-wrap gap-2">
      {items.map((t) => (
        <li key={t.id} className="min-w-0 max-w-full">
          <button
            type="button"
            onClick={() => onOpen(t)}
            aria-label={`${t.label}: ${t.left}. Open it`}
            className={cx("cv-press flex h-10 max-w-full items-center gap-1.5 rounded-[20px] px-4 text-[14px] font-bold", t.ended ? "bg-primary text-primary-foreground" : "bg-card")}
          >
            <span className="min-w-0 truncate">{t.pill}</span>
            <span aria-hidden="true">·</span>
            <span role="timer" className="cv-num shrink-0">{t.left}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A timer that ended for another step (design §3.7): its words, Open and dismiss. */
export function TimerBannerCard({ banner, onOpen, onDismiss }: { banner: TimerBanner; onOpen: () => void; onDismiss: () => void }) {
  return (
    <div role="alert" className="sticky top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 flex items-start gap-3 rounded-[22px] bg-foreground p-4 text-background">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold">{banner.title}</span>
        <span className="text-[13px] font-semibold opacity-80">{banner.body}</span>
        <button type="button" onClick={onOpen} className="cv-press mt-2 h-10 self-start rounded-[14px] bg-background px-4 text-[14px] font-extrabold text-foreground">
          {banner.open}
        </button>
      </span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}
