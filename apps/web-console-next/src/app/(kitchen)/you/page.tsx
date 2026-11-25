"use client";

import { newFrame } from "@/lib/features";
import { YouSettings } from "@/components/kitchen/you-settings-ui";
import { CanvasYou } from "@/components/kitchen/canvas-you-ui";

/**
 * You. In the new frame the Main board's YOU (cookpool-canvas CV-13: the
 * centred avatar, the cooking card, Account, Notifications, AI & assistants,
 * Privacy and Sign out, each with its sheet; `?sheet=` opens one), everywhere
 * but prod; in prod today's You (SI-6).
 */
export default function YouPage() {
  return newFrame() ? <CanvasYou /> : <YouSettings />;
}
