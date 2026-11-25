"use client";

import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { setAiSwitch, useAiSwitch, type AiSwitchKey } from "@/lib/ai-switches";
import { CanvasSwitchRow } from "../canvas/kit";
import { useAiStatus } from "./receipt-data";
import { AI_SETTINGS_LEAD, aiSettingsView, type UseBar } from "./ai-settings";

/**
 * You's AI sheet (cookpool-ai AI-7, drawn as the Main board's AI sheet by
 * cookpool-canvas CV-13): today's use against the limits as the board's
 * bars, this device's switches (AI-8's `lib/ai-switches.ts`) as switch rows,
 * and what is sent on the herb tint. While AI is off it says why, on top.
 */
export function useAiView() {
  const status = useAiStatus();
  const on: Record<AiSwitchKey, boolean> = {
    sayIt: useAiSwitch("sayIt"),
    receipt: useAiSwitch("receipt"),
    import: useAiSwitch("import"),
    voice: useAiSwitch("voice"),
    swaps: useAiSwitch("swaps"),
  };
  const view = aiSettingsView(status.data, { loading: status.loading || (!status.data && !status.error), switchOn: (k) => on[k] });
  return { status, view };
}

/** You's AI row's value: "3 of 50 used" today, once read. */
export function aiUsedValue(view: ReturnType<typeof aiSettingsView>): string | null {
  const first = view.today[0];
  return first ? `${first.text} used` : null;
}

export function AiSettingsBody() {
  const { status, view } = useAiView();
  return (
    <div className="flex flex-col gap-3">
      {view.notice ? (
        <p role="status" className="rounded-[18px] bg-[hsl(var(--cp-soon-tint))] px-4 py-3 text-[14px] font-extrabold text-[hsl(var(--cp-soon))]">
          {view.notice}
        </p>
      ) : null}

      <section aria-label="Today" className="flex flex-col gap-2.5 rounded-[20px] bg-card px-4 py-3.5">
        {view.state === "loading" ? (
          <Skeleton className="h-12 w-full" aria-hidden />
        ) : view.state === "failed" ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-muted-foreground">Couldn&apos;t load today&apos;s use</span>
            <button type="button" onClick={status.reload} className="cv-press h-9 rounded-xl bg-background px-3 text-[13px] font-extrabold">
              Try again
            </button>
          </div>
        ) : (
          view.today.map((b) => <UseBarView key={b.label} bar={b} />)
        )}
        {view.budget ? <span className={view.state === "resting" ? "text-[12px] font-semibold text-[hsl(var(--cp-soon))]" : "text-[12px] font-semibold text-muted-foreground"}>{view.budget}</span> : null}
      </section>

      <div role="group" aria-label="Switches" className="rounded-[20px] bg-card px-3.5 py-0.5 [&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
        {view.switches.map((t) => (
          <CanvasSwitchRow key={t.key} label={t.label} sub={t.sub} checked={t.on} onChange={(v) => setAiSwitch(t.key, v)} />
        ))}
      </div>

      <section aria-label="What gets sent" className="flex flex-col gap-1 rounded-[18px] bg-[hsl(var(--cp-herb-tint))] px-4 py-3.5 text-[13px] font-semibold leading-normal">
        <b className="font-extrabold">What gets sent:</b>
        {view.sent.map((l) => (
          <span key={l}>{l}</span>
        ))}
        <span className="text-muted-foreground">{AI_SETTINGS_LEAD}</span>
      </section>
    </div>
  );
}

function UseBarView({ bar }: { bar: UseBar }) {
  return (
    <div className="flex flex-col">
      <span className="cv-num flex justify-between text-[14px] font-extrabold">
        <span>{bar.label} today</span>
        <span>{bar.text}</span>
      </span>
      <span role="meter" aria-label={bar.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={bar.pct} className="mt-2.5 block h-2 rounded-[4px] bg-[hsl(var(--cp-line))]">
        <span className={bar.full ? "block h-2 rounded-[4px] bg-[hsl(var(--cp-soon))]" : "block h-2 rounded-[4px] bg-primary"} style={{ width: `${bar.pct}%` }} />
      </span>
    </div>
  );
}
