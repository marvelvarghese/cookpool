"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { MoneyManageGroup } from "@/components/kitchen/money-manage-ui";

/** Manage group (money-native MY-11): `/money/group?id=org_…`, from a group on Money's list. */
export default function MoneyGroupPage() {
  const shows = useNewFrameOnly("/money/group");
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  // DK-8: from 1024px a single page capped at 720px, centred.
  return <div data-cv="page-720" className="min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[720px]"><MoneyManageGroup /></div>;
}
