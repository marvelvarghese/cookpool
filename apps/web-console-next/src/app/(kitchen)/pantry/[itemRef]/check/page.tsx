"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import type { KitchenItem } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { usePathParam } from "@/lib/page-param";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/components/kitchen/data";
import { KS_SURFACE, KsButton, KsPushedScreen, ksButtonClass } from "@/components/ks";
import { useGroupRole } from "@/components/kitchen/ledger-data";
import { useMemberNames } from "@/components/kitchen/people-data";
import { useKitchenItem } from "@/components/kitchen/pantry-data";
import { itemRefParam, parseItemRef, type ItemRef } from "@/components/kitchen/pantry";
import { StockCheckCanvas } from "@/components/kitchen/stock-check-canvas-ui";

/**
 * Fix how much is left (cookpool-pantry PN-7, design §7): the stock check
 * of one item, from its page. The address names the item as its page's does
 * (`/pantry/me:itm_…/check`, `/pantry/org:org_…:itm_…/check`), read from the
 * address (SM-2: one prerendered file serves every item)..
 */
export default function StockCheckPage() {
  const ref = parseItemRef(usePathParam("/pantry/:itemRef/check", "itemRef"));
  if (!ref) return <CheckNotFound />;
  return <CheckLoader key={itemRefParam(ref)} itemRef={ref} />;
}

function CheckLoader({ itemRef }: { itemRef: ItemRef }) {
  const profile = useProfile();
  const item = useKitchenItem(itemRef);
  if (item.loading || profile.loading) return <CheckSkeleton />;
  if (item.error?.code === "not_found" || item.data?.state === "removed") return <CheckNotFound />;
  if (item.error || !item.data) {
    return (
      <KsPushedScreen title="Check the amount">
        <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5", KS_SURFACE)}>
          <p className="text-sm text-slate-500 ks-dark:text-slate-400">Couldn&apos;t load this item. {item.error?.message ?? ""}</p>
          <KsButton variant="secondary" onClick={item.reload}>
            Try again
          </KsButton>
        </div>
      </KsPushedScreen>
    );
  }
  const meId = profile.data?.id ?? null;
  return itemRef.kind === "group" ? (
    <GroupCheck itemRef={itemRef} item={item.data} meId={meId} />
  ) : (
    <PersonalCheck itemRef={itemRef} item={item.data} meId={meId} />
  );
}

function GroupCheck({ itemRef, item, meId }: { itemRef: ItemRef & { kind: "group" }; item: KitchenItem; meId: string | null }) {
  const { members, roleKnown, canWrite } = useGroupRole(itemRef.orgId, meId);
  const names = useMemberNames(members.data);
  const roster = React.useMemo(() => (members.data ? members.data.map((m) => m.subjectId) : null), [members.data]);
  if (!roleKnown) return <CheckSkeleton />;
  return <StockCheckCanvas itemRef={itemRef} item={item} meId={meId} names={names} roster={roster} canWrite={canWrite} />;
}

function PersonalCheck({ itemRef, item, meId }: { itemRef: ItemRef; item: KitchenItem; meId: string | null }) {
  const names = useMemberNames();
  return <StockCheckCanvas itemRef={itemRef} item={item} meId={meId} names={names} roster={null} canWrite />;
}

function CheckNotFound() {
  return (
    <KsPushedScreen title="Check the amount">
      <div className={cn("flex flex-col items-center rounded-2xl px-6 py-12 text-center", KS_SURFACE)}>
        <h2 className="font-ks-display text-lg font-bold">This item isn&apos;t in a pantry you can see</h2>
        <Link href="/pantry" className={ksButtonClass("primary", "mt-5")}>
          Back to Kitchen
        </Link>
      </div>
    </KsPushedScreen>
  );
}

function CheckSkeleton() {
  return (
    <KsPushedScreen title="Check the amount">
      <div className="space-y-4" aria-hidden>
        <Skeleton className="h-[296px] w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    </KsPushedScreen>
  );
}
