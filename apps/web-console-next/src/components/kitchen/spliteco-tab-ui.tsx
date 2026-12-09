"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { splitecoAppUrl } from "@/lib/app-config";
import { KsAvatar, KsBadge, KsGlassCard, KsMudSeparator, KsPressable, KsScreenHeader, KsStickyHeader, KsTabScreen, KsSegmented, ksStagger, formatINR } from "@/components/ks";
import { usePantries } from "./pantry-data";
import { useKitchenView } from "./kitchen-view";
import { useSplitecoActivity, useSplitecoBalances, useSplitecoPaymentHandles } from "./balances-data";
import {
  SPLITECO_FILTERS,
  activityRow,
  balanceLine,
  cookpoolBalancesView,
  filterActivity,
  groupActivity,
  settleAction,
  splitecoKitchen,
  type SplitecoFilter,
} from "./spliteco-tab";

const money = (n: number) => formatINR(n, true);

/**
 * The SplitEco tab (cookpool-shared-kitchen KS-9; the prototype's renderSplitecoView): the
 * kitchen's group in SplitEco — Owed to you / You owe, Balances with Got it and Pay UPI, and
 * Cookpool's activity by date. Nothing settles in Cookpool: Pay UPI opens a `upi://pay` link to
 * the payee's SplitEco handle, Got it opens SplitEco.
 */
export function SplitecoTab() {
  const [view] = useKitchenView();
  const pantries = usePantries();
  const orgId = splitecoKitchen(view, pantries.data);
  const on = !!orgId;
  const balances = useSplitecoBalances(orgId ?? "", on);
  const activity = useSplitecoActivity(orgId ?? "", on);
  const handles = useSplitecoPaymentHandles(orgId ?? "", on);
  const [sub, setSub] = React.useState<"balances" | "activity">("balances");
  const [filter, setFilter] = React.useState<SplitecoFilter>("all");
  const [now] = React.useState(() => new Date());

  const settleUrl = balances.data?.splitecoUrl ?? splitecoAppUrl();
  const me = activity.data?.me ?? balances.data?.people.find((p) => p.isMe)?.splitecoUserId ?? null;
  const all = activity.data?.activity ?? [];
  const b = activity.data ? cookpoolBalancesView(all, me, balances.data?.people ?? [], handles) : null;
  const shown = filterActivity(all, me, filter);
  const index = new Map((balances.data?.people ?? []).map((p, i) => [p.splitecoUserId, i]));

  const openSpliteco = () => {
    if (settleUrl) window.open(settleUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <KsTabScreen>
      <KsStickyHeader className="space-y-2 border-b border-[#4A3728]/10 px-4 pb-2 pt-2 ks-dark:border-white/10">
        <KsScreenHeader title="Spliteco" badge={<KsBadge>Cookpool Only</KsBadge>} subtitle="Cookpool expenses only · Auto-synced with SplitEco" />

        <div className="grid grid-cols-2 gap-2.5">
          <KsGlassCard className="p-3">
            <span className="text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Owed to you</span>
            <div className="mt-0.5 font-ks-display text-xl font-extrabold tabular-nums text-[#8C6239] ks-dark:text-[#C89F7B]">{money(b?.owedToYou ?? 0)}</div>
          </KsGlassCard>
          <KsGlassCard className="p-3">
            <span className="text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">You owe</span>
            <div className="mt-0.5 font-ks-display text-xl font-extrabold tabular-nums text-rose-600 ks-dark:text-rose-400">{money(b?.youOwe ?? 0)}</div>
          </KsGlassCard>
        </div>

        <KsSegmented
          label="Spliteco"
          value={sub}
          onChange={setSub}
          options={[
            { id: "balances", label: `Balances (${b?.openCount ?? 0})` },
            { id: "activity", label: `Activity (${all.length})` },
          ]}
        />
      </KsStickyHeader>

      <KsMudSeparator />
      <div className="flex flex-1 flex-col bg-white px-5 pb-6 pt-2 ks-dark:bg-[#1C1612]">

        {!on && !pantries.loading ? (
          <p className="py-8 text-center text-xs text-slate-400">Join a shared kitchen to split with SplitEco</p>
        ) : sub === "balances" ? (
          activity.loading || pantries.loading ? (
            <p className="py-8 text-center text-xs text-slate-400">Loading…</p>
          ) : !b ? (
            <CantReach onRetry={activity.reload} />
          ) : (
            <div className="divide-y divide-slate-100 ks-dark:divide-white/5">
              {b.rows.map((row, i) => {
                const action = settleAction(row);
                return (
                  <div key={row.splitecoUserId} style={ksStagger(i)} className="stagger-item flex items-center justify-between gap-2 py-3.5">
                    <div className="flex items-center gap-3">
                      <KsAvatar name={row.name} index={row.index} />
                      <div>
                        <p className="text-sm font-semibold text-[#2B2118] ks-dark:text-white">{row.name}</p>
                        <p className={cn("text-[11px] font-medium tabular-nums", row.net > 0.01 ? "text-[#8C6239]" : row.net < -0.01 ? "text-rose-600" : "text-slate-400")}>
                          {balanceLine(row.net, money)}
                        </p>
                      </div>
                    </div>
                    {action.kind === "settled" ? (
                      <span className="text-xs font-semibold text-slate-400">✓</span>
                    ) : action.kind === "pay_upi" ? (
                      <a href={action.href} className="pressable rounded-xl bg-[#4A3728] px-4 py-2 text-xs font-bold text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950">
                        Pay UPI
                      </a>
                    ) : (
                      <KsPressable
                        type="button"
                        onClick={openSpliteco}
                        disabled={!settleUrl}
                        className={cn(
                          "rounded-xl px-4 py-2 text-xs font-bold",
                          action.kind === "got_it"
                            ? "bg-slate-100 text-[#3D2C1E] ks-dark:bg-white/10 ks-dark:text-white"
                            : "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950",
                        )}
                      >
                        {action.kind === "got_it" ? "Got it" : "Settle in SplitEco"}
                      </KsPressable>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-3 pt-1">
              {SPLITECO_FILTERS.map((f) => (
                <KsPressable
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold",
                    filter === f.id
                      ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                      : "bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                  )}
                >
                  {f.label}
                </KsPressable>
              ))}
            </div>
            {activity.loading ? (
              <p className="py-8 text-center text-xs text-slate-400">Loading…</p>
            ) : !activity.data ? (
              <CantReach onRetry={activity.reload} />
            ) : (
              <div className="space-y-4">
                {groupActivity(shown, now).map((g) => (
                  <div key={g.label}>
                    <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">{g.label}</span>
                    <div className="divide-y divide-slate-100 ks-dark:divide-white/5">
                      {g.items.map((a) => {
                        const row = activityRow(a, me, money);
                        return (
                          <div key={row.id} className="flex items-center justify-between gap-2 py-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <KsAvatar name={row.user.name} index={row.user.splitecoUserId ? (index.get(row.user.splitecoUserId) ?? null) : null} size="sm" className="h-8 w-8 rounded-xl text-[11px]" />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold text-[#2B2118] ks-dark:text-white">{row.title}</p>
                                <p className="truncate text-[11px] text-slate-500 ks-dark:text-slate-400">{row.line}</p>
                              </div>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 font-ks-display text-[13px] font-bold tabular-nums",
                                row.tone === "owed" ? "text-[#8C6239]" : row.tone === "owe" ? "text-rose-600" : "text-slate-500",
                              )}
                            >
                              {row.amount}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {shown.length === 0 ? <p className="py-8 text-center text-xs text-slate-400">No matching activity</p> : null}
              </div>
            )}
          </>
        )}
      </div>
    </KsTabScreen>
  );
}

function CantReach({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="status" className="space-y-2 py-8 text-center">
      <p className="text-xs font-semibold text-amber-700">Can&apos;t reach SplitEco</p>
      <KsPressable type="button" onClick={onRetry} className="text-xs font-bold text-[#8C6239]">
        Try again
      </KsPressable>
    </div>
  );
}
