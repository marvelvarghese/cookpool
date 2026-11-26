"use client";

import dynamic from "next/dynamic";
import { newFrame } from "@/lib/features";
import { NewHome } from "@/components/kitchen/new-home-ui";

/**
 * Home: the new frame's (`NewHome`) everywhere but prod, today's
 * (`today-home-page.tsx`) in prod (cookpool-recipes RC-2).
 *
 * cookpool-native NV-5: each frame downloads only its own Home. Today's is
 * its own chunk, fetched the moment this page runs in prod (so it is on its
 * way before React asks for it) and never in the new frame.
 */
const loadToday = () => import("@/components/kitchen/today-home-page").then((m) => m.TodayHome);
const TodayHome = dynamic(loadToday, { ssr: false });
if (typeof window !== "undefined" && !newFrame()) void loadToday();

export default function HomePage() {
  return newFrame() ? <NewHome /> : <TodayHome />;
}
