"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePantries } from "@/components/kitchen/pantry-data";
import { pantryKey } from "@/components/kitchen/pantry";
import { KsAddItemSheet } from "./add-item-sheet";
import { KsScanSheet } from "./scan-sheet";

/**
 * The /pantry mount for Add and Scan (KS-5): `?sheet=add` opens the catalogue,
 * `?sheet=scan` (with `&mode=multi` for Multi-Photo) the scanner, into the
 * kitchen `?pantry=` names (else your own). Closing drops the params.
 */
export function KsPantrySheets() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const sheet = params.get("sheet");
  const pantries = usePantries();
  const key = params.get("pantry");
  const kitchen = React.useMemo(() => {
    const list = pantries.data ?? [];
    return list.find((p) => pantryKey(p) === key) ?? list.find((p) => p.kind === "personal") ?? null;
  }, [pantries.data, key]);

  const close = React.useCallback(() => {
    const next = new URLSearchParams(params.toString());
    next.delete("sheet");
    next.delete("mode");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, router, pathname]);

  return (
    <>
      <KsAddItemSheet open={sheet === "add"} onClose={close} kitchen={kitchen} />
      <KsScanSheet open={sheet === "scan"} onClose={close} kitchen={kitchen} initialMode={params.get("mode") === "multi" ? "multi" : "receipt"} />
    </>
  );
}
