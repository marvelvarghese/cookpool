"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

const Sheets = dynamic(() => import("./pantry-sheets").then((m) => m.KsPantrySheets), { ssr: false });

/**
 * The /pantry mount (KS-5): the Add and Scan sheets are their own chunk,
 * fetched only once `?sheet=` asks for one (Kitchen's bundle budget).
 */
export function KsPantrySheetsMount() {
  const sheet = useSearchParams().get("sheet");
  const [wanted, setWanted] = React.useState(false);
  React.useEffect(() => {
    if (sheet === "add" || sheet === "scan") setWanted(true);
  }, [sheet]);
  return wanted ? <Sheets /> : null;
}
