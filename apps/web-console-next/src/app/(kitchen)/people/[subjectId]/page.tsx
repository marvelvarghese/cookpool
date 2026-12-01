"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A person's page was what was between you two in money (CP-9; MY-21). The
 * money is gone (SX-2: balances live in SplitEco), so an
 * old link leads to People.
 */
export default function PersonPage() {
  const router = useRouter();
  React.useEffect(() => {
    router.replace("/people");
  }, [router]);
  return <Skeleton className="h-[180px] w-full rounded-[22px]" aria-hidden />;
}
