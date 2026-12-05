"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CanvasYou } from "@/components/kitchen/canvas-you-ui";

/** Where `/you` itself goes now that You is no tab (cookpool-shared-kitchen KS-11): the Cook avatar's Settings sheet. */
const YOU_ROOT_REDIRECT = "/cook?sheet=settings";

/**
 * You is no longer a tab (cookpool-shared-kitchen KS-11): `/you` goes to the Settings sheet on Cook.
 * `/you?sheet=…` (where the `/you/*` pages land, and `?open=sheet:…` on desktop) still opens that
 * sheet of the Main board's YOU (cookpool-canvas CV-13).
 */
export default function YouPage() {
  return (
    <React.Suspense fallback={null}>
      <YouOrSettings />
    </React.Suspense>
  );
}

function YouOrSettings() {
  const params = useSearchParams();
  const router = useRouter();
  const sheet = Boolean(params?.get("sheet") || params?.get("open"));
  React.useEffect(() => {
    if (!sheet) router.replace(YOU_ROOT_REDIRECT);
  }, [sheet, router]);
  return sheet ? <CanvasYou /> : null;
}
