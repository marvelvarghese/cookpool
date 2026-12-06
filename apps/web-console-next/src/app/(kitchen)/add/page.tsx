"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { KsPressable, KsStickyHeader, KsTabScreen } from "@/components/ks";

/** Camera-first Add page placeholder (CK-2); built out with 3-snap drawer in CK-4. */
export default function AddPage() {
  const router = useRouter();
  return (
    <KsTabScreen>
      <KsStickyHeader className="flex items-center justify-between px-4 pb-2 pt-3">
        <KsPressable
          onClick={() => router.push("/pantry")}
          aria-label="Back to Pantry"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white bg-white/95 text-[#2B2118] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </KsPressable>
        <h1 className="font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">Add Items</h1>
        <div className="w-9" />
      </KsStickyHeader>
      <div className="px-5 py-8 text-center text-xs text-slate-500 ks-dark:text-slate-400">
        Camera-first batch add loading…
      </div>
    </KsTabScreen>
  );
}
