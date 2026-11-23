"use client";

import * as React from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CookHub } from "./cook-hub-ui";

/**
 * What can I cook? (cookpool-masala TM-7): Kitchen's cook strip opens the Cook hub
 * as a tall sheet over the kitchen — Cook now (Can make · Missing 1), Saved
 * recipes, New dish, Explore, From a photo and Community, all as /cook has them —
 * so cooking starts where the food is. /cook stays for links into it.
 */
export function CookListSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto flex max-h-[88dvh] max-w-xl flex-col rounded-t-[30px] border-x-0 bg-background px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2.5">
        <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-border" />
        <SheetTitle className="sr-only">What can I cook?</SheetTitle>
        <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-2">
          <CookHub />
        </div>
      </SheetContent>
    </Sheet>
  );
}
