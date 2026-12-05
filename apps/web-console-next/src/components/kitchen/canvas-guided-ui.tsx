"use client";

import * as React from "react";
import { FoodIcon } from "./food-icon-ui";
import type { FoodIconName } from "./food-icons";
import type { SegmentState, StripItem, TimerBanner } from "./cook-guided-screens";
import type { TimerPanel } from "./canvas-guided";
import { KS_SURFACE, KsButton, KsPushedScreen } from "@/components/ks";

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
}

export function CanvasStep(p: CanvasStepProps) {
  const pct = p.timer ? Math.round(Math.min(1, Math.max(0, p.timer.fraction)) * 100) : 0;
  return (
    <div data-cv="guided" className="contents">
      <KsPushedScreen
        title={<span className="tabular-nums">Step {p.number} of {p.of}</span>}
        subtitle={<span className="font-bold uppercase tracking-wide">{p.title}</span>}
        onBack={p.onBack}
        action={
          <button type="button" aria-label="Read this step aloud" onClick={p.onReadAloud} className={cx("pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 ks-dark:text-slate-200", KS_SURFACE)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /></svg>
          </button>
        }
        header={
          <div className="flex flex-col gap-3">
            {p.banner}
            <div role="progressbar" aria-label={`Step ${p.number} of ${p.of}`} aria-valuemin={1} aria-valuemax={p.of} aria-valuenow={p.number} className="flex gap-1">
              {p.segments.map((s, i) => (
                <span key={i} data-segment={s} className={cx("h-1.5 flex-1 rounded-full", s === "done" || s === "current" ? "bg-emerald-500" : "bg-slate-200 ks-dark:bg-white/10")} />
              ))}
            </div>
            {p.strip}
          </div>
        }
        bodyClassName="gap-4"
        footer={
          <div data-toast-above="" className="grid grid-cols-[1fr_2fr] gap-2.5">
            <KsButton variant="secondary" onClick={p.onBack} className="h-14 rounded-2xl text-[15px]">Back</KsButton>
            <KsButton variant="emerald" onClick={p.onNext} className="h-14 rounded-2xl text-[15px]">{p.nextLabel}</KsButton>
          </div>
        }
      >
        <div className={cx("rounded-2xl px-5 py-[22px]", KS_SURFACE)}>
          <p className="font-ks-display text-[24px] font-bold leading-[1.3] text-slate-900 ks-dark:text-white">{p.text}</p>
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
            <p className="mt-3 text-xs font-semibold text-slate-500 ks-dark:text-slate-400">{[p.flame, p.tip].filter(Boolean).join(" · ")}</p>
          ) : null}
        </div>
        {p.timer ? (
          <div data-cv="timer" className={cx("flex items-center gap-[18px] rounded-2xl p-5", KS_SURFACE)}>
            <div
              className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-full"
              style={{ background: `conic-gradient(rgb(16 185 129) 0 ${pct}%, rgb(148 163 184 / 0.25) ${pct}% 100%)` }}
            >
              <div role="timer" className="flex h-[86px] w-[86px] items-center justify-center rounded-full bg-white font-ks-display text-[24px] font-bold tabular-nums text-slate-900 ks-dark:bg-[#121821] ks-dark:text-white">{p.timer.clock}</div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-ks-display text-[15px] font-bold text-slate-900 ks-dark:text-white">{p.timer.title}</div>
              <div className="text-xs text-slate-500 ks-dark:text-slate-400">{p.timer.sub}</div>
              <KsButton variant="ghost" onClick={p.onTimer} className="mt-2.5 h-10">{p.timer.button.label}</KsButton>
            </div>
          </div>
        ) : null}
        {p.meanwhile ? (
          <button type="button" onClick={p.meanwhile.onDo} data-cv="meanwhile" className="pressable rounded-2xl border border-amber-200/80 bg-amber-50 px-4 py-3.5 text-left ks-dark:border-amber-500/20 ks-dark:bg-amber-500/10">
            <span className="block text-[10px] font-bold tracking-wide text-amber-700 ks-dark:text-amber-400">MEANWHILE</span>
            <span className="mt-0.5 block text-[15px] font-bold text-slate-900 ks-dark:text-white">{p.meanwhile.text}</span>
          </button>
        ) : null}
        {p.quiet}
      </KsPushedScreen>
    </div>
  );
}

/** A quiet line under the cards (13/700, the accent's ink). */
export function QuietLine({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 self-center rounded-lg px-2 text-xs font-bold text-emerald-700 ks-dark:text-emerald-400">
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
            className={cx("pressable flex h-10 max-w-full items-center gap-1.5 rounded-full px-4 text-xs font-bold", t.ended ? "bg-emerald-600 text-white ks-dark:bg-emerald-500 ks-dark:text-slate-950" : cx("text-slate-800 ks-dark:text-white", KS_SURFACE))}
          >
            <span className="min-w-0 truncate">{t.pill}</span>
            <span aria-hidden="true">·</span>
            <span role="timer" className="shrink-0 tabular-nums">{t.left}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A timer that ended for another step (design §3.7): its words, Open and dismiss. */
export function TimerBannerCard({ banner, onOpen, onDismiss }: { banner: TimerBanner; onOpen: () => void; onDismiss: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-slate-900 p-4 text-white ks-dark:bg-white ks-dark:text-slate-900">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-ks-display text-[15px] font-bold">{banner.title}</span>
        <span className="text-xs opacity-80">{banner.body}</span>
        <button type="button" onClick={onOpen} className="pressable mt-2 h-10 self-start rounded-xl bg-white px-4 text-xs font-bold text-slate-900 ks-dark:bg-slate-900 ks-dark:text-white">
          {banner.open}
        </button>
      </span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}
