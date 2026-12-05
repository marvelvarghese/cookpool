"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { nextScrollTop } from "./tab-scroll";

/** Saves the scroller's position per path as you leave it and restores it (or the top) on arrival. */
export function TabScrollMemory({ scroller }: { scroller: React.RefObject<HTMLElement | null> }) {
  const pathname = usePathname() ?? "/";
  const saved = React.useRef(new Map<string, number>());
  const current = React.useRef(pathname);

  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => saved.current.set(current.current, el.scrollTop);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller]);

  React.useLayoutEffect(() => {
    current.current = pathname;
    const el = scroller.current;
    if (el) el.scrollTop = nextScrollTop(saved.current, pathname);
  }, [pathname, scroller]);

  return null;
}
