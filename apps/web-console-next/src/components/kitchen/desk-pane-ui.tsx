"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { PathOverride } from "@/lib/page-param";
import DishPage from "@/app/(kitchen)/dishes/[dishRef]/page";
import { CanvasMorph, useDesk } from "../canvas/kit";
import { parseSplitOpen, type SplitOpen } from "../canvas/split";
import { PaneBack } from "./back-ui";
import { PostScreen } from "./community-post-ui";
import { PersonProfileScreen } from "./community-profile-ui";
import { deskTargetOf, deskTargetPath, type DeskKind } from "./desk-pane";

/**
 * cookpool-desktop DK-10: Community (feed | post) and Notifications (list |
 * the row's target). From 1024px a press on a row's link to a post, a person
 * or a dish opens that screen in the CanvasSplit's pane (`?open=<kind>:<id>`)
 * instead of leaving the list; every other link navigates as today. Below
 * 1024px nothing here acts: no click is taken and the address is not read.
 */

/** What the pane shows: the `?open=` at desktop (read once), then the rows pressed. */
export function useDeskOpen(kinds: readonly DeskKind[]): [SplitOpen | null, (next: SplitOpen | null) => void] {
  const desk = useDesk();
  const params = useSearchParams();
  const [open, setOpen] = React.useState<SplitOpen | null>(() => parseSplitOpen(params?.get("open"), kinds));
  return [desk ? open : null, setOpen];
}

/** A click handler for the list (capture phase): a plain press on a link the pane can show opens it there. */
export function useDeskClick(kinds: readonly DeskKind[], onOpen: (open: SplitOpen) => void): ((e: React.MouseEvent) => void) | undefined {
  const desk = useDesk();
  if (!desk) return undefined;
  return (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]");
    if (!a || (a.getAttribute("target") ?? "_self") !== "_self") return;
    const open = deskTargetOf(a.getAttribute("href") ?? "", kinds);
    if (!open) return;
    e.preventDefault();
    onOpen(open);
  };
}

/** The opened screen in the pane: the page itself, reading its address from `?open=`; Back and Escape close it. */
export function DeskTarget({ open, onClose }: { open: SplitOpen | null; onClose: () => void }) {
  const path = open ? deskTargetPath(open) : null;
  return (
    <CanvasMorph open={!!open} from={null} label={open?.kind === "post" ? "Post" : open?.kind === "dish" ? "Dish" : "Profile"} onClose={onClose}>
      {open && path ? (
        <PaneBack.Provider value={onClose}>
          <PathOverride.Provider value={path}>
            <div data-desk-target={open.kind} key={path} className="mx-auto flex w-full max-w-[720px] flex-col px-8 py-6">
              {open.kind === "post" ? <PostScreen /> : open.kind === "person" ? <PersonProfileScreen /> : <DishPage />}
            </div>
          </PathOverride.Provider>
        </PaneBack.Provider>
      ) : null}
    </CanvasMorph>
  );
}
