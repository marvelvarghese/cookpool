"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { readStoredToken } from "@/lib/session";
import { HOME_PATH } from "@/lib/safe-next";
import { SplashSurface } from "@/components/kitchen/splash-ui";
import { KITCHEN_NEW_LOOK_CLASS, KITCHEN_THEME_CLASSES } from "@/components/kitchen/theme";

/**
 * App entry. The console opens as Cookpool (CP-5): a signed-in person lands on
 * Pantry (`HOME_PATH`, cookpool-shared-kitchen KS-2), anyone else on /login. The admin console stays at /orgs and /account.
 * localStorage is client-only, so this resolves on the client and replaces
 * history (no extra entry), painting the Shared Kitchen splash (KS-14) meanwhile so
 * there is no bare text flash before Pantry takes over.
 */
export default function HomePage() {
  const router = useRouter();
  React.useEffect(() => {
    router.replace(readStoredToken() ? HOME_PATH : "/login");
  }, [router]);

  return (
    <div className={cn(...KITCHEN_THEME_CLASSES, KITCHEN_NEW_LOOK_CLASS, "min-h-dvh bg-background text-foreground")}>
      <SplashSurface />
    </div>
  );
}
