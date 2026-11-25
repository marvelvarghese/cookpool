"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { frameRedirect, newFrame } from "@/lib/features";
import { youSheetHref, type YouSheet } from "./you-canvas";

/**
 * A page that exists only in the new frame (cookpool-recipes RC-2, design
 * §1.1): in today's frame (prod) it sends the visitor where `frameRedirect`
 * says — Money to Home, settings to You — replacing itself, so Back does not
 * bring them to it again. True while the page may show.
 */
export function useNewFrameOnly(page: string): boolean {
  const router = useRouter();
  const on = newFrame();
  const to = frameRedirect(page, on);
  React.useEffect(() => {
    if (to) router.replace(to);
  }, [router, to]);
  return to === null;
}

/**
 * An old You page in the new frame (cookpool-canvas CV-13): You with its
 * sheet open, replacing itself; in prod `useNewFrameOnly` sends it to You.
 */
export function YouSheetRedirect({ page, sheet }: { page: string; sheet: YouSheet }) {
  const router = useRouter();
  const shows = useNewFrameOnly(page);
  React.useEffect(() => {
    if (shows) router.replace(youSheetHref(sheet));
  }, [shows, router, sheet]);
  return <div aria-hidden className="h-8 w-32 animate-pulse rounded-md bg-muted" />;
}
