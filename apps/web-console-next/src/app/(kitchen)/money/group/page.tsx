"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { moneyGroupHref } from "@/components/kitchen/money-native";
import { manageGroupIdFrom } from "@/components/kitchen/money-manage";

/**
 * `/money/group?id=org_…`, once the Manage page (MY-11). A group's settings
 * are now a drawer in Money's group layer (the owner, 2026-11-26), so an old
 * link lands there; with no group it is Money's group list.
 */
export default function MoneyGroupPage() {
  const router = useKitchenRouter();
  const id = manageGroupIdFrom(useSearchParams());
  React.useEffect(() => {
    router.replace(id ? moneyGroupHref(id) : "/money?list=groups");
  }, [router, id]);
  return <Skeleton className="h-8 w-32" aria-hidden />;
}
