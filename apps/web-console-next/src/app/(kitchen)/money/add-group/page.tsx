"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { MoneyAddGroup } from "@/components/kitchen/money-add-group-ui";

/** Add group, from Money's + Group and Add group row. The Add group sheet (MY-9). */
export default function MoneyAddGroupPage() {
  const shows = useNewFrameOnly("/money");
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  // DK-8: from 1024px a single page capped at 720px, centred.
  return <div data-cv="page-720" className="min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[720px]"><MoneyAddGroup /></div>;
}
