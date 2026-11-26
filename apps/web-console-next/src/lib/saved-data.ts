/**
 * cookpool-native NV-4: the app opens with your data, not skeletons.
 *
 * The query cache lived in memory only, so every launch of the installed app
 * started empty and every tab painted skeletons until the network answered.
 * Now a copy of what was read (successful queries only) is kept on the phone
 * in IndexedDB, one entry per account, and put back into the cache before
 * the pages mount (the kitchen layout waits for it, a few ms). The network
 * then refreshes it behind the screen as before (staleTime, refetch on
 * focus), so what you see is the last thing you saw, then today's.
 *
 * - Per account: the entry's key is a hash of the session token, so another
 *   account on the same phone never reads it. Signing out deletes them all.
 * - Per build: an entry saved by another build is dropped, so a data shape
 *   that changed in a deploy is never painted; the first launch after a
 *   deploy reads from the network once.
 * - At most a week old, at most MAX_BYTES; only the app's own reads (SAVE).
 * - Best effort: no IndexedDB (a private window), a quota error or a broken
 *   entry just means an empty start, as before.
 */
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";

export const DB_NAME = "cookpool-saved";
export const STORE = "cache";
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_BYTES = 3 * 1024 * 1024;
/** How long after the last change the copy is written (and at once when the app is hidden). */
export const SAVE_DEBOUNCE_MS = 1500;

/**
 * What may be written to the phone: the kitchen's and Money's own reads,
 * by the first part of their key (lib/query-keys.ts). Nothing else: no
 * sign-in or passkeys, push, assistants, join codes, the admin console's
 * keys, billing or secrets.
 */
export const SAVE = [
  "orgs", "profile", "members", "kitchenSettings", "kitchenLedger", "kitchenMe", "money", "kitchenMembers",
  "kitchenPantry", "kitchenRecipeBook", "kitchenAlwaysHave", "kitchenStaples", "kitchenDishes", "kitchenCommunity",
] as const;
/** …and within them, never a search or a link's code (typed text, or a secret in a URL), nor who you blocked or who asked to follow you. */
export const NEVER = ["search", "link", "history", "blocks", "requests"] as const;

export interface SavedEntry {
  buster: string;
  savedAt: number;
  state: DehydratedState;
}

/** Whether a query with this key may be saved. */
export function savable(key: readonly unknown[]): boolean {
  const [head, ...rest] = key;
  if (typeof head !== "string" || !(SAVE as readonly string[]).includes(head)) return false;
  return !rest.some((part) => typeof part === "string" && (NEVER as readonly string[]).includes(part));
}

/** Whether a saved entry may be put back: this build's, and recent. */
export function usable(entry: unknown, buster: string, now: number): entry is SavedEntry {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Partial<SavedEntry>;
  return e.buster === buster && typeof e.savedAt === "number" && now - e.savedAt >= 0 && now - e.savedAt <= MAX_AGE_MS && !!e.state && Array.isArray(e.state.queries);
}

/** The cache as an entry, or null when it is too big to keep. */
export function snapshot(qc: QueryClient, buster: string, now: number): SavedEntry | null {
  const state = dehydrate(qc, {
    shouldDehydrateQuery: (q) => q.state.status === "success" && q.state.data !== undefined && savable(q.queryKey),
    shouldDehydrateMutation: () => false,
  });
  const entry: SavedEntry = { buster, savedAt: now, state };
  try {
    return JSON.stringify(entry).length <= MAX_BYTES ? entry : null;
  } catch {
    return null; // something unserialisable in the cache: keep nothing rather than half
  }
}

/** The entry's key for a session: a hash of its token (never the token itself). */
export async function accountKey(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(`cookpool-saved:${token}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

// ── IndexedDB ─────────────────────────────────────────────────────

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined);
        try {
          const tx = db.transaction(STORE, mode);
          const req = work(tx.objectStore(STORE));
          tx.oncomplete = () => {
            db.close();
            resolve(req ? (req.result as T) : undefined);
          };
          tx.onerror = tx.onabort = () => {
            db.close();
            resolve(undefined);
          };
        } catch {
          db.close();
          resolve(undefined);
        }
      }),
  );
}

/** Put this account's saved copy back into the cache. True when something was restored. */
export async function restore(qc: QueryClient, key: string, buster: string, now = Date.now()): Promise<boolean> {
  const entry = await run<unknown>("readonly", (s) => s.get(key));
  if (!usable(entry, buster, now)) {
    if (entry !== undefined) void run("readwrite", (s) => s.delete(key));
    return false;
  }
  try {
    hydrate(qc, entry.state);
    return true;
  } catch {
    void run("readwrite", (s) => s.delete(key));
    return false;
  }
}

/** Write this account's copy now. */
export async function save(qc: QueryClient, key: string, buster: string, now = Date.now()): Promise<void> {
  const entry = snapshot(qc, buster, now);
  if (!entry) return;
  await run("readwrite", (s) => s.put(entry, key));
}

/** Signed out: every account's copy goes. */
export function forgetAll(): Promise<unknown> {
  return run("readwrite", (s) => s.clear());
}
