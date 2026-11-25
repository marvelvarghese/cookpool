"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";
import { moneyViewFrom } from "@/components/kitchen/money-native";
import { moneyOpenFrom } from "@/components/kitchen/canvas-group";

/**
 * Money (cookpool-canvas CV-10): the Main board's Money, opening on People.
 * The first build's `?side=people` and `?person=<id>` still open their view.
 * CV-12: `?group=<id>` grows that group open (`&settle=1` with its Settle
 * up), `?list=groups` opens on Groups, `&sheet=new|join` with that sheet.
 * It exists only in the new frame: a prod visitor is sent Home.
 */
export default function MoneyPage() {
  const shows = useNewFrameOnly("/money");
  const params = useSearchParams();
  const view = moneyViewFrom(params);
  const open = moneyOpenFrom(params);
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list={open.list} personId={view.kind === "person" ? view.subjectId : null} group={open.group} sheet={open.sheet} />;
}
