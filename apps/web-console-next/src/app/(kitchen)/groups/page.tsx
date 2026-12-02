"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { newFrame } from "@/lib/features";
import { Button } from "@/components/ui/button";
import { SkeletonRow } from "@/components/ui/skeleton";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { useGroups } from "@/components/kitchen/data";
import { filterGroups, groupMemberNames, sortGroups } from "@/components/kitchen/groups";
import { showGroupSearch } from "@/components/kitchen/group-page";
import { KCard, K_BUTTON, K_BUTTON_QUIET, K_ROWS, K_SECTION, K_TITLE } from "@/components/kitchen/kit";
import { PatternAvatar, SW_BTN, SW_BTN_PRIMARY } from "@/components/kitchen/sw-ui";
import { useMyBalances } from "@/components/kitchen/people-data";
import { NewGroupDialog } from "@/components/kitchen/new-group-dialog";

/**
 * Groups (CP-5; SM-11; the revamp RV-5, the canvas's `RvGroups`): Start a
 * kitchen (SX-4: import a SplitEco group or create one; joining happens in
 * SplitEco) as one quiet button at the top, then the search (always
 * in the new frame, past 8 groups in today's), then one list, the groups you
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
  // The revamp (RV-5): the search is always there in the new frame; today's frame keeps it past 8 groups.
  const searching = all.length > 0 && (newFrame() || showGroupSearch(all.length));
  // The new frame's search also finds a group by the people in it (RV-23).
  const members = React.useMemo(() => (newFrame() ? groupMemberNames(balances.data?.people) : null), [balances.data]);
  const shown = React.useMemo(
    () => sortGroups(filterGroups(all, searching ? query : "", members), "recent", recentSlugs),
    [all, query, searching, members, recentSlugs],
  );

  return (
    <div className="space-y-3.5">
      <header className="sticky top-0 z-20 -mx-[var(--cp-gutter,16px)] flex items-center justify-between gap-2 border-b border-[var(--sw-line)] bg-[var(--sw-bg)] px-4 py-3 md:-mt-4">
        <h1 className={cn(K_TITLE, "min-w-0 flex-1 text-[var(--sw-fg)]")}>Groups</h1>
        <button type="button" className={cn(SW_BTN, SW_BTN_PRIMARY, "text-[14px]")} onClick={() => setNewOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          <span>Start a kitchen</span>
        </button>
      </header>

      {searching ? (
        <label className="flex h-10 items-center gap-2 rounded-[8px] border border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-3 text-[var(--sw-muted)] shadow-inner transition-colors focus-within:border-[var(--sw-teal)] focus-within:bg-[var(--sw-bg)]">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <span className="sr-only">Search groups</span>
          <input
            id="group-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={newFrame() ? "Search groups or people" : "Search groups"}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[15px] font-normal text-[var(--sw-fg)] outline-none placeholder:text-[var(--sw-muted)]"
          />
        </label>
      ) : null}

      {groups.loading ? (
        <KCard className="px-4" aria-hidden>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </KCard>
      ) : groups.error ? (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load your groups.</p>
          <Button variant="ghost" className={K_BUTTON_QUIET} onClick={groups.reload}>
            Try again
          </Button>
        </KCard>
      ) : all.length === 0 ? (
        <KCard className="flex flex-col items-center px-6 py-10 text-center">
          <h2 className={K_SECTION}>No groups yet</h2>
        </KCard>
      ) : shown.length === 0 ? (
        <KCard className="flex flex-col items-center px-6 py-6 text-center">
          <p className="text-[15px] font-normal text-muted-foreground">No match</p>
          <Button variant="ghost" className={cn(K_BUTTON, "mt-1 text-cp-accent-text")} onClick={() => setQuery("")}>
            Clear search
          </Button>
        </KCard>
      ) : (
        <ul className={K_ROWS}>
          {shown.map((g) => {
            const k = kitchen.get(g.id);
            const meta = k ? `${k.memberCount} ${k.memberCount === 1 ? "person" : "people"}` : null;
            return (
              <li key={g.id}>
                <Link
                  href={`/groups/${g.slug}`}
                  className="flex min-h-[58px] items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--sw-bg-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <PatternAvatar seed={g.id} initial={g.name.slice(0, 1)} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-[var(--sw-fg)]">{g.name}</span>
                    {meta ? <span className="block truncate text-[13px] font-normal text-[var(--sw-muted)]">{meta}</span> : null}
                  </span>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sw-muted)]" aria-hidden />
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
    </div>
  );
}
