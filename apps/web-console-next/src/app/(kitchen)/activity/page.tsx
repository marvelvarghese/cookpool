"use client";

import * as React from "react";
import { KsMudSeparator, KsScreenHeader, KsStickyHeader, KsTabScreen } from "@/components/ks";

/** Activity tab placeholder (CK-2); built out with filters, swipe-delete & infinite scroll in CK-5. */
export default function ActivityPage() {
  return (
    <KsTabScreen>
      <KsStickyHeader className="px-5 pb-3 pt-4">
        <KsScreenHeader title="Activity" subtitle="Recent pantry additions and usage" />
      </KsStickyHeader>
      <KsMudSeparator />
      <div className="flex-1 bg-white px-5 py-8 text-center text-xs text-slate-500 ks-dark:bg-[#1C1612] ks-dark:text-slate-400">
        Activity feed loading…
      </div>
    </KsTabScreen>
  );
}
