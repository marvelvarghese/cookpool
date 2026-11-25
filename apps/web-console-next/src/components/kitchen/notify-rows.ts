/**
 * Notifications (cookpool-canvas CV-16, the Inbox board), the pure part:
 * the two rows the device adds to the list (installing, when this browser
 * can and the app is not installed; turning on push, when this device can
 * get it and it is off), the words of the screen, and which rows are read.
 * These are what the quiet frame (CV-3) took off Home: the Install card
 * and the push prompts. Dependency-free, so it is unit-testable.
 */

import { CARD_LINE, CARD_TITLE } from "@/lib/install";

export const NOTIFY_SCREEN = Object.freeze({
  title: "Notifications",
  markAll: "Mark all read",
  today: "TODAY",
  earlier: "EARLIER",
  settings: "Notification settings",
  empty: "Nothing new",
  emptyLine: "When someone cooks, pays you or asks, it shows here.",
});

export interface DeviceRow {
  key: "device:install" | "device:push";
  title: string;
  sub: string;
  /** The one button. */
  action: string;
}

export const PUSH_OFF_ROW = Object.freeze({ title: "Turn on notifications", sub: "Know when someone cooks, pays or asks", action: "Turn on" });

/**
 * The device's rows, in order: Install Cookpool (Install, or How on an
 * iPhone, which has no prompt), then Turn on notifications. `install` is
 * the install way when this browser can install and has not ("prompt",
 * "ios"), else null; `pushOff` is true when this device can get push and
 * no kind is on here.
 */
export function deviceRows({ install, pushOff }: { install: "prompt" | "ios" | null; pushOff: boolean }): DeviceRow[] {
  const out: DeviceRow[] = [];
  if (install) out.push({ key: "device:install", title: CARD_TITLE, sub: CARD_LINE, action: install === "ios" ? "How" : "Install" });
  if (pushOff) out.push({ key: "device:push", ...PUSH_OFF_ROW });
  return out;
}

/** The keys not yet read here (Mark all read reads them all). */
export function unreadKeys(keys: readonly string[], read: ReadonlySet<string>): string[] {
  return keys.filter((k) => !read.has(k));
}

/** Where this device keeps what it has read (there is no server read state). */
export const READ_STORE = "cookpool:notify-read";

/** The read keys, from storage: at most the last 300. */
export function parseRead(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-300) : []);
  } catch {
    return new Set();
  }
}
