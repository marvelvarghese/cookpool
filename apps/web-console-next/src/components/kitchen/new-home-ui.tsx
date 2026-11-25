"use client";

import { UpForGrabs } from "./up-for-grabs-ui";
import * as React from "react";
import type { AskInboxItem } from "@saas/contracts/kitchen";
import { useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { useProfile } from "./data";
import { personInitials } from "./you";
import { useMemberNames } from "./people-data";
import { useInbox } from "./inbox-data";
import { askArrival, askCardsShown, parseAskParam, type AnsweredAsk } from "./ask-card";
import { NeedsYou } from "./inbox-needs-ui";
import { ResumeStrip } from "./new-home-parts-ui";
import { HomeCookTonight, HomeKitchenSwitch, HomeQuickActions, HomeSearch } from "./canvas-home-ui";

/**
 * The new frame's Home, exactly the canvas's Main board (cookpool-canvas
 * CV-4): the kitchen switcher and your avatar, one search, four round food
 * actions, the cooking session you left (with Resume), Cook tonight, Up for
 * grabs, and Needs you — a card per row, three then See all, "All caught up"
 * when there are none. No greeting, no balance pill (Money is a tab), no
 * install card (CV-3). One column on the phone, as the board.
 *
 * cookpool-desktop DK-5 (design.md decision 5): at 1024px and wider Home is
 * two columns, the switcher, search, actions, the session you left and Cook
 * tonight on the left, Up for grabs and Needs you on the right. Below 1024px
 * each column wrapper is `display: contents`, so the phone's layout is the
 * single column it always was.
 */
export function NewHome() {
  const profile = useProfile();
  const user = profile.data;
  const meId = user?.id ?? null;
  const names = useMemberNames();
  const inbox = useInbox();
  // Ask before use (cookpool-pantry PN-9): the asks you answer are Needs you's first rows.
  const asks = useHomeAsks(inbox.data?.asks ?? null);

  return (
    <div data-home="canvas" className="cv-rise mx-auto flex max-w-[480px] flex-col gap-[18px] min-[1024px]:grid min-[1024px]:max-w-[1120px] min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[1024px]:items-start min-[1024px]:gap-8">
      <div data-home-col="left" className="contents min-[1024px]:flex min-[1024px]:flex-col min-[1024px]:gap-[18px]">
        <HomeKitchenSwitch initials={user ? personInitials(user) : ""} />
        <HomeSearch />
        <HomeQuickActions />
        <ResumeStrip meId={meId} />
        <HomeCookTonight />
      </div>
      <div data-home-col="right" className="contents min-[1024px]:flex min-[1024px]:flex-col min-[1024px]:gap-[18px]">
        <UpForGrabs meId={meId} names={names} />
        <NeedsYou inbox={inbox} meId={meId} names={names} asks={asks} caughtUp cards />
      </div>
    </div>
  );
}

/**
 * The ask cards' state on Home (PN-9): the answers given here (each card
 * stays, with Undo, after the inbox moves on), and `?ask=<askId>` — the
 * push's address — scrolling to that card and lighting it up, or saying it
 * was already answered. The address drops `?ask=` once it is used.
 */
function useHomeAsks(listed: readonly AskInboxItem[] | null) {
  const params = useSearchParams();
  const { toast } = useToast();
  const target = parseAskParam(params?.get("ask"));
  const [answered, setAnsweredMap] = React.useState<ReadonlyMap<string, AnsweredAsk>>(new Map());
  const [highlight, setHighlight] = React.useState<string | null>(null);
  const setAnswered = React.useCallback((id: string, a: AnsweredAsk | null) => {
    setAnsweredMap((m) => {
      const next = new Map(m);
      if (a) next.set(id, a);
      else next.delete(id);
      return next;
    });
  }, []);
  const shown = askCardsShown(listed, answered);
  const shownIds = listed === null ? null : shown.map((s) => s.ask.id);
  const arrival = askArrival(target, shownIds);
  const used = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!target || !arrival || used.current === target) return;
    used.current = target;
    const now = new URLSearchParams(window.location.search);
    now.delete("ask");
    const qs = now.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    if (arrival === "gone") {
      toast({ kind: "warning", title: "Already answered", description: "That ask was answered or has lapsed." });
      return;
    }
    setHighlight(target);
    window.requestAnimationFrame(() => document.querySelector(`[data-ask-id="${target}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }, [target, arrival, toast]);
  // The light goes out after a few seconds.
  React.useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [highlight]);
  return { answered, setAnswered, highlight, count: shown.length };
}
