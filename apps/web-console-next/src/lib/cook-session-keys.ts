/**
 * Where a cooking session is kept on this device (cookpool-recipes RC-6), with
 * nothing else: signing out and the kitchen layout's "is a session open?"
 * check read these without loading the cooking engine (cook-session.ts),
 * cookpool-native NV-5.
 */

/** The key a person's draft is kept under. */
export function sessionKey(prefix: string, accountId: string): string {
  return `${prefix}.session.${accountId}`;
}

/** Fired on this page when a draft is written or cleared (the store's), so the layout's check updates at once. */
export const COOK_SESSION_CHANGE = "cookpool:cook-session";

/** Every account's draft under `prefix` in `storage` goes (signing out). */
export function clearSessionKeys(storage: { readonly length?: number; key?(i: number): string | null; removeItem(k: string): void }, prefix: string): void {
  const start = `${prefix}.session.`;
  const keys: string[] = [];
  for (let i = 0; i < (storage.length ?? 0); i++) {
    const k = storage.key?.(i);
    if (k && k.startsWith(start)) keys.push(k);
  }
  for (const k of keys) storage.removeItem(k);
}
