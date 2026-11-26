"use client";

import dynamic from "next/dynamic";
import { newFrame } from "@/lib/features";
import { CanvasYou } from "@/components/kitchen/canvas-you-ui";

/**
 * You. In the new frame the Main board's YOU (cookpool-canvas CV-13: the
 * centred avatar, the cooking card, Account, Notifications, AI & assistants,
 * Privacy and Sign out, each with its sheet; `?sheet=` opens one), everywhere
 * but prod; in prod today's You (SI-6).
 *
 * cookpool-native NV-5: today's You is its own chunk, fetched the moment this
 * page runs in prod and never in the new frame.
 */
const loadToday = () => import("@/components/kitchen/you-settings-ui").then((m) => m.YouSettings);
const YouSettings = dynamic(loadToday, { ssr: false });
if (typeof window !== "undefined" && !newFrame()) void loadToday();

export default function YouPage() {
  return newFrame() ? <CanvasYou /> : <YouSettings />;
}
