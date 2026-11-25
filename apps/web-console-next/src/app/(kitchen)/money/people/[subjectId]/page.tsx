"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";
import { usePathParam } from "@/lib/page-param";

/** `/money/people/<subject id>` (MY-21's address): Money with that person's page open (CV-10). */
export default function MoneyPersonPage() {
  const shows = useNewFrameOnly("/money/people/:subjectId");
  const subjectId = decodeURIComponent(usePathParam("/money/people/:subjectId", "subjectId"));
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list="people" personId={subjectId} />;
}
