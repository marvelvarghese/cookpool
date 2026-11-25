"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";

/** `/money/people` (MY-21's address): Money on its People side (CV-10). */
export default function MoneyPeoplePage() {
  const shows = useNewFrameOnly("/money/people");
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list="people" />;
}
