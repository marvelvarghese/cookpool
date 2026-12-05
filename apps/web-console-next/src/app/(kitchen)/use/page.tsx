"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { pantryHrefFromUse } from "@/components/kitchen/pantry-list";

/**
 * Use something (cookpool-pantry PN-5, design §4): there is one way to log, from the Pantry.
 * `/use` → `/pantry?focus=1`, and `/use?item=me:itm_…` → `/pantry?open=me:itm_…`, replacing itself.
 * (Today's Use page went with the old frame, cookpool-shared-kitchen KS-11.)
 */
export default function UsePage() {
  return (
    <React.Suspense fallback={null}>
      <ToThePantry />
    </React.Suspense>
  );
}

function ToThePantry() {
  const searchParams = useSearchParams();
  const router = useKitchenRouter();
  const to = pantryHrefFromUse(searchParams?.get("item"));
  React.useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return <Skeleton className="h-12 w-full rounded-[14px]" aria-hidden />;
}
