"use client";

import { YouSheetPage } from "@/components/kitchen/canvas-you-ui";

/**
 * Blocked people (CM-5) is You's blocked sheet (cookpool-canvas CV-13): the
 * address lands on You with it open.
 */
export default function Page() {
  return <YouSheetPage sheet="blocked" />;
}
