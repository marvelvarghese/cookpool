import { appConfig } from "./app-config";

/**
 * Where long prep is remembered on this device (long-prep-store.ts's), alone
 * (cookpool-native NV-17): signing out clears it, and importing the store put
 * the recipes and measures on every tab.
 */
export const longPrepKey = (): string => `${appConfig().storagePrefix}.long-prep`;

/** Forget it (signing out of this device). */
export function clearLongPrepKey(): void {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(longPrepKey());
  } catch {
    /* nothing to forget */
  }
}
