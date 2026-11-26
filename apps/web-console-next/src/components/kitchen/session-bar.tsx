"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { appConfig } from "@/lib/app-config";
import { COOK_SESSION_CHANGE, sessionKey } from "@/lib/cook-session-keys";
import { useProfile } from "./data";

/**
 * The cooking session's bar (session-bar-body.tsx), behind a light check.
 *
 * cookpool-native NV-5: the kitchen layout mounts this on every tab, and the
 * bar itself needs the whole cooking engine (cook-session.ts and what it
 * imports). So the layout only asks "is a session kept for this person?"
 * (a storage key, cook-session-keys.ts), and the bar's chunk loads when the
 * answer is yes.
 */
const SessionBarBody = dynamic(() => import("./session-bar-body").then((m) => m.SessionBarBody), { ssr: false });

/** Whether a cooking session is kept on this device for `accountId` (re-reads on this page's and other tabs' changes). */
export function useHasCookSession(accountId: string | null): boolean {
  const subscribe = React.useCallback((onChange: () => void) => {
    window.addEventListener(COOK_SESSION_CHANGE, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(COOK_SESSION_CHANGE, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  const get = React.useCallback(() => {
    if (!accountId) return false;
    try {
      return window.localStorage.getItem(sessionKey(appConfig().storagePrefix, accountId)) !== null;
    } catch {
      return false;
    }
  }, [accountId]);
  return React.useSyncExternalStore(subscribe, get, () => false);
}

export function SessionBar({ rail = false }: { rail?: boolean } = {}) {
  const profile = useProfile();
  const kept = useHasCookSession(profile.data?.id ?? null);
  return kept ? <SessionBarBody rail={rail} /> : null;
}
