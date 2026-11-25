"use client";

import { YouSheetRedirect } from "@/components/kitchen/frame-ui";

/**
 * Connected assistants (MC-4) is You's assistants sheet in the new frame (cookpool-canvas CV-13): the
 * address lands on You with it open. It exists only in the new frame: today's
 * visitor is sent to You (`NEW_FRAME_ONLY`).
 */
export default function Page() {
  return <YouSheetRedirect page="/you/assistants" sheet="assistants" />;
}
