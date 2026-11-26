"use client";

import dynamic from "next/dynamic";
import { newFrame } from "@/lib/features";
import { NewPantry } from "@/components/kitchen/pantry-new-ui";

/**
 * Pantry: the new frame's Kitchen (`NewPantry`, cookpool-pantry PN-5) everywhere
 * but prod, today's (`today-pantry-page.tsx`) in prod.
 *
 * cookpool-native NV-5: each frame downloads only its own. Today's is its own
 * chunk, fetched the moment this page runs in prod and never in the new frame.
 */
const loadToday = () => import("@/components/kitchen/today-pantry-page").then((m) => m.TodaysPantry);
const TodaysPantry = dynamic(loadToday, { ssr: false });
if (typeof window !== "undefined" && !newFrame()) void loadToday();

export default function PantryPage() {
  return newFrame() ? <NewPantry /> : <TodaysPantry />;
}
