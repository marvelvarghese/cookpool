"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";

/**
 * `/money/settle?group=org_…&to=usr_…` (a dish, a group, a profile): Money
 * with Record a payment open, you paying that person in that group (CV-10).
 * Without both, Money's Groups side. The new frame only.
 */
export default function MoneySettlePage() {
  const shows = useNewFrameOnly("/money/settle");
  const params = useSearchParams();
  const groupId = params?.get("group") ?? null;
  const toId = params?.get("to") ?? null;
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list="groups" settle={groupId && toId ? { groupId, toId } : null} />;
}
