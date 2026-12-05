"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import { ChevronRight, Settings } from "lucide-react";
import type { PublicOrganization } from "@saas/contracts/membership";
import { usePathParam } from "@/lib/page-param";
import { cn } from "@/lib/cn";
import { recordRecentGroup, rememberGroupId, rememberedGroupId } from "@/lib/recent-groups";
import { usePrefetchKitchen } from "@/components/kitchen/prefetch";
import { Skeleton } from "@/components/ui/skeleton";
import { useGroups, useProfile } from "@/components/kitchen/data";
import { KS_SURFACE, KsButton, KsGlassCard, KsPushedScreen, ksButtonClass } from "@/components/ks";
import { useGroupRole } from "@/components/kitchen/ledger-data";
import { ActivityFeed } from "@/components/kitchen/activity-feed";
import { useMemberNames } from "@/components/kitchen/people-data";
import { usePantries } from "@/components/kitchen/pantry-data";
import { countWords } from "@/components/kitchen/pantry";
import { GroupDishesPanel } from "@/components/kitchen/dish-ui";
import { KitchenBalancesCard } from "@/components/kitchen/balances-ui";
import { GROUP_ACTIVITY_ROWS, GROUP_DISH_ROWS } from "@/components/kitchen/group-page";

/**
 * One group (CP-5, the ledger since CP-8; SM-11 under the seven rules): its
 * name and your money in it, one main button, then what happened and where
 * the group stands — see `GroupView`. Since CP-9 every member sees everyone
 * by name, each balance opens that person, and a viewer sees no write
 * actions. Its settings are their own page (`./settings`).
 */
export default function GroupPage() {
  const slug = usePathParam("/groups/:orgSlug", "orgSlug");
  const groups = useGroups();
  const group = groups.data?.find((g) => g.slug === slug) ?? null;
  const foundSlug = group?.slug ?? null;
  const foundId = group?.id ?? null;
  const prefetch = usePrefetchKitchen();

  // Opened cold, the group's own reads start beside the group list, by the
  // id this slug had last time (SM-5): no waiting for one before the other.
  React.useEffect(() => {
    const known = rememberedGroupId(slug);
    if (known) prefetch.group(known);
  }, [slug, prefetch]);

  React.useEffect(() => {
    if (!foundSlug) return;
    recordRecentGroup(foundSlug);
    if (foundId) rememberGroupId(foundSlug, foundId);
  }, [foundSlug, foundId]);

  // A group just created or joined may not be in the cached list yet: wait for
  // the refetch before deciding the person is not in it.
  if (groups.loading || (!group && groups.fetching)) return <GroupSkeleton />;
  if (groups.error) {
    return (
      <KsPushedScreen title="Group">
        <KsGlassCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-slate-500 ks-dark:text-slate-400">Couldn&apos;t load this group.</p>
          <KsButton variant="ghost" onClick={groups.reload}>
            Try again
          </KsButton>
        </KsGlassCard>
      </KsPushedScreen>
    );
  }
  if (!group) return <NotInGroup />;
  // Money's group layer is gone (SX-2): every frame shows the group's page.
  return <GroupView group={group} />;
}

/**
 * The group's everyday page (SM-11): its name with Back and Settings, then
 * Activity (five rows, See all), Dishes (three, See all) and the pantry as
 * one row. Its money is SplitEco's (SX-7): Balances reads the group's
 * balances there, with Open in SplitEco and no settle up. Invite, the waste rule, the currency,
 * members and Leave are behind Settings (`/groups/{slug}/settings`).
 */
function GroupView({ group }: { group: PublicOrganization }) {
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const { members, canWrite } = useGroupRole(group.id, myId);
  const names = useMemberNames(members.data);

  return (
    <KsPushedScreen
      title={group.name}
      action={
        <Link
          href={`/groups/${group.slug}/settings`}
          aria-label="Settings"
          className="pressable grid h-10 w-10 place-items-center rounded-full border border-slate-200/80 bg-white text-slate-700 shadow-sm ks-dark:border-white/10 ks-dark:bg-[#121821] ks-dark:text-slate-200"
        >
          <Settings className="h-5 w-5" aria-hidden />
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="min-w-0 space-y-4">
          <section aria-labelledby="group-activity" className="space-y-2">
            <h2 id="group-activity" className={SECTION_TITLE}>
              Activity
            </h2>
            <ActivityFeed
              orgId={group.id}
              slug={group.slug}
              meId={myId}
              canWrite={canWrite}
              limit={GROUP_ACTIVITY_ROWS}
            />
          </section>
        </div>
        <div className="min-w-0 space-y-4">
          <section aria-labelledby="group-balances" className="space-y-2">
            <h2 id="group-balances" className={SECTION_TITLE}>
              Balances
            </h2>
            <KitchenBalancesCard orgId={group.id} />
          </section>
          <section aria-labelledby="group-dishes" className="space-y-2">
            <h2 id="group-dishes" className={SECTION_TITLE}>
              Dishes
            </h2>
            <GroupDishesPanel orgId={group.id} meId={myId} names={names} limit={GROUP_DISH_ROWS} />
          </section>
          <PantryRow orgId={group.id} />
        </div>
      </div>
    </KsPushedScreen>
  );
}

const SECTION_TITLE = "font-ks-display text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400";
/** The group's pantry as one row: how many items, opening Pantry on it. */
function PantryRow({ orgId }: { orgId: string }) {
  const pantries = usePantries();
  const pantry = pantries.data?.find((p) => p.kind === "group" && p.orgId === orgId) ?? null;
  return (
    <Link
      id="group-pantry"
      href={`/pantry?pantry=${encodeURIComponent(orgId)}`}
      className={cn("pressable flex min-h-[54px] items-center gap-3 rounded-2xl px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", KS_SURFACE)}
    >
      <span className="min-w-0 flex-1 text-[15px] font-bold">Pantry</span>
      {pantry ? <span className="shrink-0 text-sm text-muted-foreground">{countWords(pantry.itemCount, "item")}</span> : null}
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

// ── States ─────────────────────────────────────────────────────────

function NotInGroup() {
  return (
    <KsPushedScreen title="Group">
      <KsGlassCard className="flex flex-col items-center px-6 py-10 text-center">
        <h2 className="font-ks-display text-lg font-bold">You&apos;re not in this group</h2>
        <Link href="/groups" className={ksButtonClass("emerald", "mt-4")}>
          Your groups
        </Link>
      </KsGlassCard>
    </KsPushedScreen>
  );
}

function GroupSkeleton() {
  return (
    <KsPushedScreen>
      <div className="space-y-4" aria-hidden>
        <Skeleton className="h-[84px] w-full rounded-2xl" />
        <Skeleton className="h-[60px] w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </KsPushedScreen>
  );
}
