"use client";

import * as React from "react";
import { KsPantrySheetsMount } from "@/components/ks-pantry/mount";
import { KsPantry } from "@/components/kitchen/ks-pantry-ui";

/** Pantry: the Shared Kitchen's Pantry tab (`KsPantry`, cookpool-shared-kitchen KS-3). */
export default function PantryPage() {
  return (
    <>
      <KsPantry />
      {/* KS-5: ?sheet=add | ?sheet=scan */}
      <React.Suspense fallback={null}>
        <KsPantrySheetsMount />
      </React.Suspense>
    </>
  );
}
