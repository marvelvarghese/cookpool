"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session";
import { pageBuildId } from "@/lib/sw-client";
import { SAVE_DEBOUNCE_MS, accountKey, restore, save } from "@/lib/saved-data";

/** The longest the pages wait for the saved copy before they mount without it. */
export const RESTORE_WAIT_MS = 400;

const Restored = React.createContext(true);
const HadSaved = React.createContext(false);

/** True once this account's saved data is back in the cache (or there was none, or it took too long). */
export function useSavedDataRestored(): boolean {
  return React.useContext(Restored);
}

/** True when IndexedDB restored a usable saved copy for this session (warm launch vs cold boot). */
export function useHadSavedData(): boolean {
  return React.useContext(HadSaved);
}

/**
 * cookpool-native NV-4 (lib/saved-data.ts): puts this account's saved copy
 * back into the query cache on launch, keeps the copy up to date while the
 * app runs (a while after the last change, and at once when the app is
 * hidden: the moment a phone may kill it), and starts over for another
 * account. Signing out deletes every copy (lib/session.tsx).
 */
export function SavedData({ children }: { children: React.ReactNode }) {
  const { token } = useSession();
  const qc = useQueryClient();
  const [restored, setRestored] = React.useState(false);
  const [hadSaved, setHadSaved] = React.useState(false);

  React.useEffect(() => {
    if (!token) {
      setHadSaved(false);
      setRestored(true);
      return;
    }
    setHadSaved(false);
    setRestored(false);
    const buster = pageBuildId() ?? "local";
    let key: string | null = null;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = setTimeout(() => live && setRestored(true), RESTORE_WAIT_MS);

    const saveNow = () => {
      clearTimeout(timer);
      if (live && key) void save(qc, key, buster);
    };
    const saveSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(saveNow, SAVE_DEBOUNCE_MS);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") saveNow();
    };

    let unsubscribe = () => {};
    void accountKey(token)
      .then(async (k) => {
        if (!live) return;
        key = k;
        const ok = await restore(qc, k, buster);
        if (live) setHadSaved(ok);
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(giveUp);
        if (!live) return;
        setRestored(true);
        // Only what changes a query's data is worth a write.
        unsubscribe = qc.getQueryCache().subscribe((e) => {
          if (e.type === "updated" && e.action.type === "success") saveSoon();
        });
        document.addEventListener("visibilitychange", onHide);
        window.addEventListener("pagehide", saveNow);
      });

    return () => {
      live = false;
      clearTimeout(giveUp);
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", saveNow);
    };
  }, [token, qc]);

  return (
    <Restored.Provider value={restored}>
      <HadSaved.Provider value={hadSaved}>{children}</HadSaved.Provider>
    </Restored.Provider>
  );
}
