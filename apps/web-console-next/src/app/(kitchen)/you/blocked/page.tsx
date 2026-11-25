"use client";

import { YouSheetRedirect } from "@/components/kitchen/frame-ui";

/**
 * Blocked people (CM-5) is You's blocked sheet in the new frame (cookpool-canvas CV-13): the
 * address lands on You with it open. It exists only in the new frame: today's
 * visitor is sent to You (`NEW_FRAME_ONLY`).
 */
export default function Page() {
  return <YouSheetRedirect page="/you/blocked" sheet="blocked" />;
}
