"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";
import { moneyViewFrom } from "@/components/kitchen/money-native";

/**
 * Money (cookpool-canvas CV-10): the Main board's Money, opening on People.
 * The first build's `?side=people` and `?person=<id>` still open their view.
 * It exists only in the new frame: a prod visitor is sent Home.
 */
export default function MoneyPage() {
  const shows = useNewFrameOnly("/money");
  const view = moneyViewFrom(useSearchParams());
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list="people" personId={view.kind === "person" ? view.subjectId : null} />;
}
