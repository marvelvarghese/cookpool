"use client";

import Link from "@/components/kitchen/link";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { newFrame } from "@/lib/features";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackButton } from "@/components/kitchen/back-ui";
import { useGroups, useProfile } from "@/components/kitchen/data";
import { KCard, K_BUTTON } from "@/components/kitchen/kit";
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
    <div className="space-y-4">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        {newFrame() ? (
          // In the new frame People is reached from Money, not a tab (cookpool-recipes RC-2): it has a Back.
          <div className="flex min-w-0 items-center gap-1">
            <BackButton />
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">People</h1>
          </div>
        ) : (
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">People</h1>
        )}
        {group ? (
          <Link
            href="/people"
            aria-label={`${group.name}: show every group`}
            className="inline-flex min-h-11 max-w-[60%] items-center gap-1.5 rounded-full border border-primary bg-accent pl-4 pr-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="truncate">{group.name}</span>
            <X className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        ) : null}
      </header>

      {balances.loading || (slug && groups.loading) ? (
        <div className="space-y-4" aria-hidden>
          <Skeleton className="h-[88px] w-full rounded-[22px]" />
          <Skeleton className="h-40 w-full rounded-[22px]" />
        </div>
      ) : balances.error || !data ? (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load your people.</p>
          <Button variant="outline" className={K_BUTTON} onClick={balances.reload}>
            Try again
          </Button>
        </KCard>
      ) : data.groups.length === 0 ? (
        <KCard className="flex flex-col items-center px-6 py-10 text-center">
          <h2 className="text-lg font-bold tracking-tight">No one here yet</h2>
          <Button asChild className={cn(K_BUTTON, "mt-4")}>
            <Link href="/groups">Your groups</Link>
          </Button>
        </KCard>
      ) : (
        <div className="space-y-5 min-[900px]:max-w-2xl">
          <div className="min-w-0 space-y-5">
            <Everyone rows={everyoneIn(data, group?.id)} myId={myId} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Everyone you share a group with, as faces. */
function Everyone({ rows, myId }: { rows: readonly PeopleRow[]; myId: string | null }) {
  const names = useMemberNames();
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="people-everyone" className="space-y-2">
      <h2 id="people-everyone" className="text-lg font-extrabold tracking-tight">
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
