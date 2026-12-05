"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/components/kitchen/data";
import { useKitchenItem } from "@/components/kitchen/pantry-data";
import { parseItemRef, type ItemRef } from "@/components/kitchen/pantry";
import { cookSessions } from "@/lib/cook-session-store";
import { SESSION_PATH, addItemLine, blankSession, isEmptySession } from "@/components/kitchen/cook-session";
import { KsCookTab } from "@/components/ks/cook-ui";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";

/**
 * Cook: the Shared Kitchen's Cook tab, the prototype's recipe list (`KsCookTab`,
 * cookpool-shared-kitchen KS-6). Cook with it (`/cook?item=me:itm_…`) puts the item in the
 * cooking session (one already open, else a new one), then opens it (cookpool-canvas CV-7).
 * The old Cook hub and today's dish maker went with the old frame (KS-11).
 */
export default function CookPage() {
  const searchParams = useSearchParams();
  const item = searchParams?.get("item") ?? null;
  if (!item) return <KsCookTab />;
  return <CookWithItem linked={parseItemRef(item)} />;
}

/** Cook with it (CV-7): the item goes into the session (one already open, else a new one), then the session. */
function CookWithItem({ linked }: { linked: ItemRef | null }) {
  const router = useKitchenRouter();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const item = useKitchenItem(linked);
  const done = React.useRef(false);
  React.useEffect(() => {
    if (done.current || !meId || (linked && !item.data && !item.error)) return;
    done.current = true;
    if (item.data) {
      const open = cookSessions.read(meId);
      cookSessions.write(meId, addItemLine(open && !isEmptySession(open) ? open : blankSession(new Date()), item.data));
    }
    router.replace(SESSION_PATH);
  }, [meId, linked, item.data, item.error, router]);
  return <Skeleton className="h-8 w-48" aria-hidden />;
}
