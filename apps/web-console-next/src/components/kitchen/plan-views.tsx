"use client";

import * as React from "react";
import Link from "./link";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { LearnedBadge } from "./guided-views";
import { CV_CARD_LABEL } from "../canvas/kit";
import { KsPushedScreen } from "@/components/ks";
import { planNote, planTotals, type Plan, type PlanRow, type PlanSize } from "./guided-steps";

/**
 * The plan in the look of the Recipe and Guided boards (cookpool-canvas
 * CV-17; no board draws it): the white head (Back, the recipe's name as the
 * eyebrow, "The plan"), the size switch, the three totals as white cards, the
 * steps in one card, each numbered on the tint (a hands-off step's on the
 * line's fill) with its range, the learned badge, its rule and a bar, and the
 * board's MEANWHILE card under a hands-off step; then Start step by step held
 * at the foot. No reads or writes here (the Back control is handed in: it
 * needs the router), so it is rendered in tests.
 */
export function PlanView({
  onBack,
  name,
  plan,
  sizes,
  onSize,
  startHref,
}: {
  onBack?: (() => void) | undefined;
  name: string;
  plan: Plan;
  sizes: readonly PlanSize[];
  onSize: (factorMilli: number) => void;
  startHref: string;
}) {
  const timed = plan.rows.some((r) => r.time !== null);
  return (
    <KsPushedScreen
      title="The plan"
      subtitle={sizes.length === 1 && sizes[0] ? `${name} · ${sizes[0].label}` : name}
      onBack={onBack}
      noBack={!onBack}
      footer={
        <div data-cv="foot-bar">
          <Link href={startHref} className="pressable flex h-14 w-full items-center justify-center rounded-2xl px-4 text-[15px] font-bold bg-emerald-600 text-white shadow-md ks-dark:bg-emerald-500 ks-dark:text-slate-950">
            Start step by step
          </Link>
        </div>
      }
    >
      <div data-cv="plan" className="flex flex-col gap-3.5 pt-1">
        {sizes.length > 1 ? (
          <div role="group" aria-label="Size" className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 ks-dark:bg-white/10">
            {sizes.map((s) => {
              const on = s.factorMilli === plan.factorMilli;
              return (
                <button
                  key={s.factorMilli}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onSize(s.factorMilli)}
                  className={cn("pressable min-h-10 truncate rounded-lg px-2 text-xs font-bold tabular-nums", on ? "bg-white text-slate-900 shadow-sm ks-dark:bg-white/15 ks-dark:text-white" : "text-slate-500 ks-dark:text-slate-400")}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <dl className="grid grid-cols-3 gap-2.5">
          {planTotals(plan.totals).map((t) => (
            <div key={t.label} className="flex flex-col rounded-2xl px-3.5 py-3 border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821]">
              <dd className="cv-num order-1 text-[18px] font-extrabold leading-tight">{t.value}</dd>
              <dt className="order-2 text-[12px] font-semibold text-muted-foreground">{t.label}</dt>
            </div>
          ))}
        </dl>
        {planNote(plan) ? <p className="px-1 text-[13px] font-semibold text-muted-foreground">{planNote(plan)}</p> : null}

        <section aria-label="Steps" className="flex flex-col gap-2.5 rounded-2xl px-4 py-3.5 border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821]">
          <h2 className={CV_CARD_LABEL}>STEPS · {plan.rows.length}</h2>
          <ol className="flex flex-col">
            {plan.rows.map((row, i) => (
              <PlanRowItem key={row.position} row={row} first={i === 0} />
            ))}
          </ol>
        </section>

        <p className="px-1 text-[13px] font-semibold leading-relaxed text-muted-foreground">
          {timed
            ? "Each step's real time is kept with the size you cooked. After 5 cooks a range shows here and on the step. It never changes the recipe's words."
            : "No step has a time yet. Its owner can add one in Edit."}
        </p>
      </div>
    </KsPushedScreen>
  );
}

/** One step of the plan. */
function PlanRowItem({ row, first }: { row: PlanRow; first: boolean }) {
  return (
    <li className={cn("py-2.5", !first && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className={cn(
            "cv-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold",
            row.handsOff ? "bg-cp-line text-muted-foreground" : "bg-cp-accent-tint text-cp-accent-text",
          )}
        >{row.number}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[14px] font-semibold leading-snug">
            <span className="sr-only">Step {row.number}: </span>
            {row.text}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {row.time ? (
              <span className="cv-num text-[12px] font-extrabold">
                {row.time}
                {row.handsOff ? " · hands off" : ""}
              </span>
            ) : row.handsOff ? (
              <span className="text-[12px] font-extrabold">Hands off</span>
            ) : null}
            {row.learned ? <LearnedBadge text={row.learned} /> : null}
            {row.rule ? <span className="text-[12px] font-semibold text-muted-foreground">{row.rule}</span> : null}
            {row.longPrep ? <span className="text-[12px] font-semibold text-cp-soon">Long prep · do it first</span> : row.phase === "prep" ? <span className="text-[12px] font-semibold text-muted-foreground">Prep</span> : null}
          </span>
          <span aria-hidden className="h-1.5 overflow-hidden rounded-[3px] bg-cp-line">
            {row.bar > 0 ? <span className={cn("block h-full rounded-[3px]", row.handsOff ? "bg-cp-accent-tint" : "bg-primary")} style={{ width: `${row.bar}%` }} /> : null}
          </span>
        </span>
      </div>
      {row.meanwhile ? (
        <p className="ml-[34px] mt-2 rounded-[22px] bg-cp-soon-tint px-4 py-3 text-[15px] font-bold">
          <span className="block text-[12px] font-extrabold text-cp-soon">MEANWHILE</span>
          {row.meanwhile.replace(/^Meanwhile: /, "")}
        </p>
      ) : null}
    </li>
  );
}

export function PlanSkeleton() {
  return (
    <KsPushedScreen title="The plan" noBack>
      <div className="flex flex-col gap-3.5" aria-hidden>
        <Skeleton className="h-11 w-full rounded-[22px]" />
        <div className="grid grid-cols-3 gap-2.5">
          <Skeleton className="h-16 rounded-[24px]" />
          <Skeleton className="h-16 rounded-[24px]" />
          <Skeleton className="h-16 rounded-[24px]" />
        </div>
        <Skeleton className="h-96 w-full rounded-[24px]" />
      </div>
    </KsPushedScreen>
  );
}
