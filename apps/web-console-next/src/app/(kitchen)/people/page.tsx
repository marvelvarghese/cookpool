"use client";

import Link from "@/components/kitchen/link";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { KsButton, KsGlassCard, KsPushedScreen, ksButtonClass } from "@/components/ks";
import { useGroups, useProfile } from "@/components/kitchen/data";
import { Face } from "@/components/kitchen/faces-ui";
import { useMemberNames, useMyBalances } from "@/components/kitchen/people-data";
import { everyoneIn, type PeopleRow } from "@/components/kitchen/people";

/**
 * People (CP-9): everyone you share a group with, as faces; `?group=` shows
 * one group's. Its money (balances, Settle up and the payments) is gone
 * (SX-2): SplitEco owns it.
 */
export default function PeoplePage() {
  return <TodayPeople />;
}

function TodayPeople() {
  const searchParams = useSearchParams();
  const groups = useGroups();
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const balances = useMyBalances();
  const slug = searchParams?.get("group") ?? null;
  const group = slug ? (groups.data?.find((g) => g.slug === slug) ?? null) : null;
  const data = balances.data;

  return (
    <KsPushedScreen
      title="People"
      action={
        group ? (
          <Link
            href="/people"
            aria-label={`${group.name}: show every group`}
            className="pressable inline-flex min-h-9 max-w-[45vw] items-center gap-1.5 rounded-full bg-emerald-50 pl-3.5 pr-2.5 text-xs font-bold text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400"
          >
            <span className="truncate">{group.name}</span>
            <X className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        ) : undefined
      }
    >
      {balances.loading || (slug && groups.loading) ? (
        <div className="space-y-4" aria-hidden>
          <Skeleton className="h-[88px] w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      ) : balances.error || !data ? (
        <KsGlassCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-slate-500 ks-dark:text-slate-400">Couldn&apos;t load your people.</p>
          <KsButton variant="secondary" onClick={balances.reload}>
            Try again
          </KsButton>
        </KsGlassCard>
      ) : data.groups.length === 0 ? (
        <KsGlassCard className="flex flex-col items-center px-6 py-10 text-center">
          <h2 className="font-ks-display text-lg font-bold">No one here yet</h2>
          <Link href="/groups" className={ksButtonClass("emerald", "mt-4")}>
            Your groups
          </Link>
        </KsGlassCard>
      ) : (
        <div className="space-y-5 min-[900px]:max-w-2xl">
          <div className="min-w-0 space-y-5">
            <Everyone rows={everyoneIn(data, group?.id)} myId={myId} />
          </div>
        </div>
      )}
    </KsPushedScreen>
  );
}

/** Everyone you share a group with, as faces. */
function Everyone({ rows, myId }: { rows: readonly PeopleRow[]; myId: string | null }) {
  const names = useMemberNames();
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="people-everyone" className="space-y-2">
      <h2 id="people-everyone" className="font-ks-display text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400">
        Everyone
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-x-1.5 gap-y-3">
        {rows.map((r) => (
          <li key={r.subjectId} className="min-w-0">
            <div className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-1">
              <Face subjectId={r.subjectId} meId={myId} names={names} className="h-[52px] w-[52px] text-[15px]" />
              <span className="max-w-full truncate text-[13px] font-semibold">{r.label}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
