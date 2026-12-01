/**
 * The calm Home's quick actions (cookpool-home HM-2, the canvas's `Main`),
 * as data: one tile each, in the board's order — Scan bill, Cook,
 * Groceries (Split went with the Money pages, SX-2; cookpool-canvas CV-4: the canvas's Home; Log use is the
 * Kitchen's, where you pick what you used) — and where each goes. Scan bill shows only while receipt scan
 * does (`receiptScanShows`): a tile that opens a refusal is worse than none.
 *
 * Unit-testable: the hrefs come from the modules that own them.
 */

import { boughtHref } from "./pantry-list";
import { RECEIPT_SCAN_HREF } from "./receipt-scan-href";

export type HomeActionKey = "scan" | "cook" | "groceries";

export interface HomeAction {
  key: HomeActionKey;
  label: string;
  href: string;
}

/** The tiles Home shows, in order: three with receipt scan, two without (Split went with Money, SX-2). */
export function homeQuickActions(scanShows: boolean): HomeAction[] {
  const all: HomeAction[] = [
    { key: "scan", label: "Scan bill", href: RECEIPT_SCAN_HREF },
    { key: "cook", label: "Cook", href: "/cook" },
    { key: "groceries", label: "Groceries", href: boughtHref() },
  ];
  return scanShows ? all : all.filter((a) => a.key !== "scan");
}
