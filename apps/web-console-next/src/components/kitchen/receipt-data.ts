"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AiReceiptResponse, AiStatus } from "@saas/contracts/kitchen";
import { wrap, type ApiResult } from "@/lib/api";
import { COOKING_AI_ON, newFrame } from "@/lib/features";
import { useSession } from "@/lib/session";
import { qk, useApiQuery } from "@/lib/query";
import { useAiSwitch } from "@/lib/ai-switches";
import type { RestockResponse } from "@saas/contracts/kitchen";
import { categoryLookups, foodCategory, receiptScanShows } from "./receipt-run";

/**
 * The reads for Scan a receipt (cookpool-ai AI-8; SplitEco's AI since SX-7):
 * the receipt read itself (`POST /v1/kitchen/me/ai/receipt`, which
 * kitchen-worker sends to SplitEco's /scan), through the SDK. Nothing here
 * writes: the run's Add is PN-6's `useShoppingRun`.
 */

/** Whether the cooking AI is available (read only while COOKING_AI_ON; Scan a receipt does not use it). */
export function useAiStatus(enabled = true) {
  const { client } = useSession();
  return useApiQuery<AiStatus>(qk.kitchenAiStatus(), () => wrap(() => client.kitchen.ai()), { enabled: enabled && COOKING_AI_ON });
}

/**
 * Whether Scan a receipt shows here: the new frame and this device's "Scan
 * receipts" switch on. SplitEco reads the photo (SX-7), so it is not behind
 * the cooking AI's switch.
 */
export function useReceiptScanShows(): boolean {
  const switchOn = useAiSwitch("receipt");
  return receiptScanShows({ isNewFrame: newFrame(), switchOn });
}

/** Read a receipt photo (base64 JPEG): kitchen-worker sends it to SplitEco's /scan (SX-7). */
export function useReadReceipt() {
  const { client } = useSession();
  return React.useCallback(
    async (image: string, signal?: AbortSignal): Promise<ApiResult<AiReceiptResponse>> =>
      wrap(() => client.kitchen.aiReceipt(image, signal ? { signal } : {})),
    [client],
  );
}

/**
 * The categories of a receipt's lines (AI-3's lines carry none): each line
 * the restock read doesn't already know is read from its `fromItemId` item,
 * else its `foodId` food, all at once while "matching to your pantries…"
 * shows. A read that fails leaves its line as "other".
 */
export function useReceiptCategories() {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (res: AiReceiptResponse, signal?: AbortSignal): Promise<Record<number, string>> => {
      const lookups = categoryLookups(res, qc.getQueryData<RestockResponse>(qk.kitchenRestock()));
      const opts = signal ? { signal } : {};
      const found = await Promise.all(
        lookups.map(async (l): Promise<[number, string | null]> => {
          try {
            if (l.kind === "item") {
              const { item } = l.pantry.kind === "group" ? await client.kitchen.getGroupItem(l.pantry.orgId, l.itemId, opts) : await client.kitchen.getPersonalItem(l.itemId, opts);
              return [l.index, item.category || null];
            }
            const foods = await client.kitchen.foods({ q: l.q, limit: 6 }, opts);
            return [l.index, foodCategory(foods.foods, l.foodId)];
          } catch {
            return [l.index, null];
          }
        }),
      );
      const out: Record<number, string> = {};
      for (const [i, c] of found) if (c) out[i] = c;
      return out;
    },
    [client, qc],
  );
}
