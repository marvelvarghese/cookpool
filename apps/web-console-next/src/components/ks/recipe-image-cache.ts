"use client";

import * as React from "react";

/**
 * Two-tier cache for Cook recipe thumbnail images (cookpool-clay-kitchen CK-10):
 *  1. Module-level in-memory `blob:` URL map for synchronous, zero-flicker tab revisits.
 *  2. Browser Cache Storage (`cookpool-recipe-thumbs-v1`) so images survive full reloads
 *     and PWA restarts without re-downloading from the network.
 */

const CACHE_NAME = "cookpool-recipe-thumbs-v1";
const memoryUrls = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let warmed = false;

export function getMemoryCachedImage(url: string | null | undefined): string | null {
  if (!url) return null;
  return memoryUrls.get(url) ?? null;
}

async function openImageCache(): Promise<Cache | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    return await window.caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

/** Resolve a thumbnail URL from memory → Cache Storage → network (and persist to Cache Storage). */
export async function resolveCachedRecipeImage(url: string): Promise<string> {
  const hit = memoryUrls.get(url);
  if (hit) return hit;

  const existing = inflight.get(url);
  if (existing) return existing;

  const job = (async () => {
    try {
      const cache = await openImageCache();
      let response: Response | undefined = cache ? await cache.match(url) : undefined;
      if (!response) {
        const fetched = await fetch(url, { mode: "cors", cache: "force-cache" });
        if (!fetched.ok) return url;
        if (cache) {
          void cache.put(url, fetched.clone()).catch(() => {});
        }
        response = fetched;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      memoryUrls.set(url, objectUrl);
      return objectUrl;
    } catch {
      return url;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, job);
  return job;
}

/** Pre-warm all catalogue recipe thumbnails once per session in the background. */
export function warmRecipeImageCache(urls: readonly string[]): void {
  if (warmed || typeof window === "undefined") return;
  warmed = true;
  void (async () => {
    for (const url of urls) {
      if (!url || memoryUrls.has(url)) continue;
      await resolveCachedRecipeImage(url);
    }
  })();
}

/** Hook that returns the cached `blob:` URL synchronously when warm, or resolves & caches it once. */
export function useCachedRecipeImage(url: string | null | undefined): { src: string | null; isCached: boolean } {
  const mem = getMemoryCachedImage(url);
  const [src, setSrc] = React.useState<string | null>(() => mem ?? url ?? null);

  React.useEffect(() => {
    if (!url) {
      setSrc(null);
      return;
    }
    const immediate = memoryUrls.get(url);
    if (immediate) {
      setSrc(immediate);
      return;
    }
    setSrc(url);
    let active = true;
    void resolveCachedRecipeImage(url).then((resolved) => {
      if (active) setSrc(resolved);
    });
    return () => {
      active = false;
    };
  }, [url]);

  return { src, isCached: Boolean(mem || (src && src.startsWith("blob:"))) };
}
