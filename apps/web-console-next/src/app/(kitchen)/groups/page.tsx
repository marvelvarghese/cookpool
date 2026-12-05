"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { SkeletonRow } from "@/components/ui/skeleton";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { useGroups } from "@/components/kitchen/data";
import { filterGroups, groupMemberNames, sortGroups } from "@/components/kitchen/groups";
import { KS_SURFACE, KsAvatar, KsButton, KsGlassCard, KsPushedScreen, KsSearch } from "@/components/ks";
import { useMyBalances } from "@/components/kitchen/people-data";
import { NewGroupDialog } from "@/components/kitchen/new-group-dialog";

/**
 * Groups (CP-5; SM-11; the revamp RV-5, the canvas's `RvGroups`): Start a
 * kitchen (SX-4: import a SplitEco group or create one; joining happens in
 * SplitEco) as one quiet button at the top, then the search, then one list, the groups you
 * opened last first, each on one line under its name: "4 people · +₹87.00",
 * the amount coloured by direction, "settled" at zero; no role words and no
 * sort control. The search finds groups by name or by the people in them (RV-23). `?new=1` opens it from elsewhere (Home's
 * empty state).
 *
 * From 900px it is the same list (SM-15): a row opens the group's page,
 * which has its money, activity, balances and dishes. The chosen group
 * beside the list — its activity again, "Everyone's balance" and the fewest
 * payments a third time — is gone (each debt shows once: the group page and
 * People have them). An old `?group=` link just shows the list.
 */
export default function GroupsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const groups = useGroups();
  const balances = useMyBalances();
  const kitchen = React.useMemo(
    () => new Map((balances.data?.groups ?? []).map((g) => [g.orgId, g] as const)),
    [balances.data],
  );
  const recentSlugs = useRecentGroupSlugs();
  const [query, setQuery] = React.useState("");
  const [newOpen, setNewOpen] = React.useState(false);

  React.useEffect(() => {
    if (searchParams?.get("new") === "1") setNewOpen(true);
  }, [searchParams]);

  // Closing a dialog opened from the URL drops the parameter, so a reload or
  // Back does not open it again.
  const dropParams = React.useCallback(() => {
    if (searchParams?.get("new") || searchParams?.get("join")) {
      router.replace(pathname ?? "/groups", { scroll: false });
    }
  }, [router, pathname, searchParams]);

  const all = groups.data ?? [];
  // The revamp (RV-5): the search is always there.
  const searching = all.length > 0;
  // The search also finds a group by the people in it (RV-23).
  const members = React.useMemo(() => groupMemberNames(balances.data?.people), [balances.data]);
  const shown = React.useMemo(
    () => sortGroups(filterGroups(all, searching ? query : "", members), "recent", recentSlugs),
    [all, query, searching, members, recentSlugs],
  );

  return (
    <KsPushedScreen
      title="Groups"
      action={
        <KsButton variant="emerald" onClick={() => setNewOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          <span>Start a kitchen</span>
        </KsButton>
      }
      header={searching ? <KsSearch value={query} onChange={setQuery} placeholder="Search groups or people" /> : undefined}
      bodyClassName="gap-3.5"
    >
      {groups.loading ? (
        <div className={cn("rounded-2xl px-4", KS_SURFACE)} aria-hidden>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </div>
      ) : groups.error ? (
        <KsGlassCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load your groups.</p>
          <KsButton variant="ghost" onClick={groups.reload}>
            Try again
          </KsButton>
        </KsGlassCard>
      ) : all.length === 0 ? (
        <KsGlassCard className="flex flex-col items-center px-6 py-10 text-center">
          <h2 className="font-ks-display text-[17px] font-semibold">No groups yet</h2>
        </KsGlassCard>
      ) : shown.length === 0 ? (
        <KsGlassCard className="flex flex-col items-center px-6 py-6 text-center">
          <p className="text-[15px] font-normal text-muted-foreground">No match</p>
          <KsButton variant="ghost" className="mt-1" onClick={() => setQuery("")}>
            Clear search
          </KsButton>
        </KsGlassCard>
      ) : (
        <ul className={cn("divide-y divide-slate-100 overflow-hidden rounded-2xl ks-dark:divide-white/10", KS_SURFACE)}>
          {shown.map((g) => {
            const k = kitchen.get(g.id);
            const meta = k ? `${k.memberCount} ${k.memberCount === 1 ? "person" : "people"}` : null;
            return (
              <li key={g.id}>
                <Link
                  href={`/groups/${g.slug}`}
                  className="flex min-h-[58px] items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-slate-50 ks-dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <KsAvatar name={g.name} index={g.name.length} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-slate-900 ks-dark:text-white">{g.name}</span>
                    {meta ? <span className="block truncate text-xs text-slate-500 ks-dark:text-slate-400">{meta}</span> : null}
                  </span>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <NewGroupDialog
        open={newOpen}
        onOpenChange={(open) => {
          setNewOpen(open);
          if (!open) dropParams();
        }}
      />
    </KsPushedScreen>
  );
}
