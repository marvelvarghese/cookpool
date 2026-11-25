"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewFrameOnly } from "@/components/kitchen/frame-ui";
import { CanvasMoney } from "@/components/kitchen/canvas-money-ui";
import { moneyViewFrom } from "@/components/kitchen/money-native";
import { moneyOpenFrom } from "@/components/kitchen/canvas-group";
import { parseSplitOpen } from "@/components/canvas/split";

/**
 * Money (cookpool-canvas CV-10): the Main board's Money, opening on People.
 * The first build's `?side=people` and `?person=<id>` still open their view.
 * CV-12: `?group=<id>` grows that group open (`&settle=1` with its Settle
 * up), `?list=groups` opens on Groups, `&sheet=new|join` with that sheet.
 * DK-4: `?open=person:<id>` or `?open=group:<id>` (the desktop pane's address) lands with it open.
 * It exists only in the new frame: a prod visitor is sent Home.
 */
export default function MoneyPage() {
  const shows = useNewFrameOnly("/money");
  const params = useSearchParams();
  const view = moneyViewFrom(params);
  const open = moneyOpenFrom(params);
  const pane = parseSplitOpen(params.get("open"), ["person", "group"]);
  if (!shows) return <Skeleton className="h-8 w-32" aria-hidden />;
  return <CanvasMoney list={open.list} personId={pane?.kind === "person" ? pane.id : view.kind === "person" ? view.subjectId : null} group={pane?.kind === "group" ? { id: pane.id, settle: false } : open.group} sheet={open.sheet} />;
}
