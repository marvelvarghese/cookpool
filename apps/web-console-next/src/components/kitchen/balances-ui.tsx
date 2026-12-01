"use client";

import * as React from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { splitecoAppUrl } from "@/lib/app-config";
import { Skeleton } from "@/components/ui/skeleton";
import { KCard } from "@/components/kitchen/kit";
import { CANT_REACH_SPLITECO, balancesCardText } from "./balances";
import { useSplitecoBalances } from "./balances-data";

const OPEN_LINK = "cv-press inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-primary";

/**
 * The kitchen's money (SX-7), where Money used to be: SplitEco's balances
 * for its group — you owe / you're owed, then who with — and Open in
 * SplitEco. Settling up is SplitEco's; there is no button for it here.
 */
export function KitchenBalancesCard({ orgId }: { orgId: string }) {
  const balances = useSplitecoBalances(orgId);
  if (balances.loading) return <Skeleton className="h-[96px] w-full rounded-[22px]" aria-hidden />;
  if (!balances.data) {
    const app = splitecoAppUrl();
    return (
      <KCard className="space-y-1 p-4" role="status">
        <p className="text-[15px] font-extrabold text-amber-700 dark:text-amber-400">{CANT_REACH_SPLITECO}</p>
        <p className="text-[13px] text-muted-foreground">Balances live in SplitEco. Try again in a moment.</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={balances.reload} className="cv-press min-h-11 text-[14px] font-bold text-primary">
            Try again
          </button>
          {app ? (
            <a href={app} target="_blank" rel="noreferrer" className={OPEN_LINK}>
              Open in SplitEco <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          ) : null}
        </div>
      </KCard>
    );
  }
  const text = balancesCardText(balances.data);
  return (
    <KCard className="space-y-2 p-4">
      <p
        className={cn(
          "text-[17px] font-extrabold tracking-tight",
          text.tone === "owe" && "text-cp-owe",
          text.tone === "owed" && "text-cp-owed",
        )}
      >
        {text.title}
      </p>
      {text.rows.length > 0 ? (
        <ul className="divide-y">
          {text.rows.map((r) => (
            <li key={r.key} className="flex min-h-11 items-center justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className={cn("shrink-0 font-bold tabular-nums", r.tone === "owe" ? "text-cp-owe" : "text-cp-owed")}>{r.amount}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {text.href ? (
        <a href={text.href} target="_blank" rel="noreferrer" className={OPEN_LINK}>
          Open in SplitEco <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      ) : null}
    </KCard>
  );
}
