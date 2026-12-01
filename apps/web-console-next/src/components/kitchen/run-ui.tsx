"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { KCard } from "@/components/kitchen/kit";
import { runCardText } from "./run";
import { useRun, useRunActions } from "./run-data";

/**
 * A run's way to SplitEco (SX-6), on the run's own screen: "Goes to SplitEco
 * in 9:41" with Undo, "Waiting to send", "Sent to SplitEco" with Open in
 * SplitEco, "Changed in SplitEco". Nothing while it is still open.
 */
export function RunStatusCard({ orgId, runId }: { orgId: string | null; runId: string }) {
  const run = useRun(orgId, runId);
  const actions = useRunActions(orgId, runId);
  const [now, setNow] = React.useState(() => Date.now());
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const pending = run.data?.status === "pending";
  React.useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pending]);
  if (!run.data) return null;
  const text = runCardText(run.data, now);
  if (!text) return null;

  const undo = async () => {
    setBusy(true);
    setError(null);
    const r = await actions.undo();
    setBusy(false);
    if (r && !r.ok) setError(r.error.message || "Couldn't undo it");
  };

  return (
    <KCard className="space-y-2 p-4" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <p
          className={cn(
            "text-[15px] font-extrabold",
            text.tone === "warn" && "text-amber-700 dark:text-amber-400",
            text.tone === "done" && "text-primary",
          )}
        >
          {text.title}
        </p>
        {text.undo ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void undo()}
            className="cv-press min-h-11 rounded-xl px-3 text-[14px] font-bold text-primary disabled:opacity-50"
          >
            Undo
          </button>
        ) : null}
      </div>
      {text.detail ? <p className="text-[13px] text-muted-foreground">{text.detail}</p> : null}
      {text.href ? (
        <a href={text.href} target="_blank" rel="noreferrer" className="cv-press inline-flex min-h-11 items-center text-[14px] font-bold text-primary">
          Open in SplitEco
        </a>
      ) : null}
      {error ? <p className="text-[13px] text-destructive">{error}</p> : null}
    </KCard>
  );
}
