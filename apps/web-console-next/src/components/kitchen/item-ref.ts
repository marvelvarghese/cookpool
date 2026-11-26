/**
 * An item's reference and the caller's own pantry key, alone (pantry.ts's,
 * cookpool-native NV-17): Back's route model (back.ts, so every screen)
 * needs only these, and importing them from pantry.ts put the pantry's
 * formatting and sorting on every tab.
 */

export const PERSONAL_PANTRY = "personal";

export type ItemRef = { kind: "personal"; itemId: string } | { kind: "group"; orgId: string; itemId: string };

export const ITEM_ID_RE = /^itm_[A-Za-z0-9]{1,64}$/;
export const ORG_ID_RE = /^org_[A-Za-z0-9]{1,64}$/;

/**
 * The item a `/pantry/[itemRef]` segment names, or null when it names none.
 * Tolerates a percent-encoded segment (`org%3Aorg_…`), as a router may pass it.
 */
export function parseItemRef(raw: string | null | undefined): ItemRef | null {
  if (!raw) return null;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const parts = value.split(":");
  if (parts.length === 2 && parts[0] === "me" && ITEM_ID_RE.test(parts[1]!)) {
    return { kind: "personal", itemId: parts[1]! };
  }
  if (parts.length === 3 && parts[0] === "org" && ORG_ID_RE.test(parts[1]!) && ITEM_ID_RE.test(parts[2]!)) {
    return { kind: "group", orgId: parts[1]!, itemId: parts[2]! };
  }
  return null;
}
