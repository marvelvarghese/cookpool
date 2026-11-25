"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { newFrame } from "@/lib/features";
import { SecurityScreen } from "@/components/kitchen/passkey-security-ui";
import { youSheetHref } from "@/components/kitchen/you-canvas";

/**
 * You → Sign-in and security (cookpool-passkeys PK-4, `PasskeyManage`): your
 * passkeys, adding one on this device, and the other ways in. In the new frame
 * it is You's Sign-in & passkeys sheet (cookpool-canvas CV-17; the sheet holds
 * the same `SecurityBody`), so the address lands on You with it open. Prod
 * keeps the page.
 */
export default function SecurityPage() {
  const router = useRouter();
  const canvas = newFrame();
  React.useEffect(() => {
    if (canvas) router.replace(youSheetHref("security"));
  }, [canvas, router]);
  if (canvas) return <div aria-hidden className="h-8 w-32 animate-pulse rounded-md bg-muted" />;
  return <SecurityScreen />;
}
