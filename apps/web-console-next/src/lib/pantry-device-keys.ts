import { appConfig } from "./app-config";

/**
 * Where the Pantry keeps this device's choices (pantry-device.ts), alone
 * (cookpool-native NV-17): signing out clears them, and importing the whole
 * pantry-device module put the "used it" engine on every tab.
 */
export const foldedKey = (): string => `${appConfig().storagePrefix}.pantry-folded`;
export const draftsKey = (): string => `${appConfig().storagePrefix}.pantry-drafts`;
// RV-10: each food's usual unit, as the tick row's unit chips last chose it.
export const unitsKey = (): string => `${appConfig().storagePrefix}.pantry-units`;

/** Forget them all (signing out of this device). */
export function clearPantryDeviceKeys(): void {
  try {
    if (typeof window === "undefined") return;
    for (const k of [foldedKey(), draftsKey(), unitsKey()]) window.localStorage.removeItem(k);
  } catch {
    // storage blocked: nothing was kept
  }
}
