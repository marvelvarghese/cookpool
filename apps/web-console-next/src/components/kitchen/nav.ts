/**
 * Cookpool's navigation model: the four tabs (a bottom bar on phones, the rail on desktop), the
 * screens that hide the bar, and the rail's Quick add. Dependency-free (no React, no icons: icons
 * are lucide names the renderer resolves) so the items and the active-tab matching are
 * unit-testable. Today's five tabs (Home · Kitchen · + Add · Groups · People), the 900px sidebar
 * and the + Add sheet went with the old frame (cookpool-shared-kitchen KS-11).
 */

export type KitchenTabId = "cook" | "pantry" | "shop" | "spliteco";

export interface KitchenNavLink {
  id: KitchenTabId;
  kind: "link";
  href: string;
  label: string;
  icon: string;
}

function underPrefix(prefix: string, pathname: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

// ── The four tabs (cookpool-shared-kitchen KS-2; were Home · Kitchen · Groups · You, TM-4) ─

/**
 * The Shared Kitchen prototype's bar (parity-inventory §1): Cook · Pantry · Shop · SplitEco, a
 * bottom bar on phones and the rail on desktop, no + (each screen's own Add and Scan replace it;
 * the old add routes, /use, /pantry/new and /pantry/run, stay reachable from them).
 */
export const NEW_FRAME_TABS: readonly KitchenNavLink[] = [
  { id: "cook", kind: "link", href: "/cook", label: "Cook", icon: "Utensils" },
  { id: "pantry", kind: "link", href: "/pantry", label: "Pantry", icon: "Package" },
  { id: "shop", kind: "link", href: "/shop", label: "Shop", icon: "ShoppingBag" },
  { id: "spliteco", kind: "link", href: "/spliteco", label: "SplitEco", icon: "Split" },
];

// Paths that belong to a tab besides its own (KS-2). Cooking — dishes, recipes, explore and
// community (`/u/…`, `/p/…`) — is Cook's; Use and Home's old pages are Pantry's; the groups and
// people pages, money's old home, are SplitEco's. You (and its /connect) belongs to no tab.
const NEW_FRAME_PREFIXES: Partial<Record<KitchenTabId, readonly string[]>> = {
  cook: ["/dishes", "/recipes", "/explore", "/r", "/community", "/u", "/p"],
  pantry: ["/use", "/home"],
  spliteco: ["/groups", "/people"],
};

/** The tab a pathname belongs to: a tab's own path or under it, or one of its extra prefixes. */
export function activeNewFrameTab(pathname: string | null | undefined): KitchenTabId | null {
  if (!pathname) return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  for (const link of NEW_FRAME_TABS) {
    const prefixes = [link.href, ...(NEW_FRAME_PREFIXES[link.id] ?? [])];
    if (prefixes.some((p) => underPrefix(p, path))) return link.id;
  }
  return null;
}

/** Whether a tab is the current page's. */
export function isTabActiveIn(id: KitchenTabId, pathname: string | null | undefined): boolean {
  return activeNewFrameTab(pathname) === id;
}

// ── Pushed screens without the tab bar (cookpool-revamp RV-19) ───

/**
 * The pushed screens that the boards draw without the floating
 * tab bar (RvItem, RvRecipe, RvCookStep, RvCooked, RvGroups): an item's page
 * (`/pantry/<ref>`, not Add item or the shopping run; the shopping list,
 * `/pantry/list`, RV-21, is hidden too), a recipe's page
 * (`/recipes/<id>`, not New recipe), the cooking session, guided or tick
 * (`/cook/session`), Cooked! (a dish's page with `?cooked=1`, until its Done
 * drops the parameter) and a group's page. Each has its own Back,
 * and its bottom bar sits at the screen's bottom instead
 * (`--cp-bottom-bar`, globals.css).
 */
const TAB_BAR_HIDDEN: readonly RegExp[] = [
  /^\/pantry\/(?!(?:new|run)$)[^/]+$/,
  /^\/recipes\/(?!new$)[^/]+$/,
  /^\/cook\/session$/,
  // CV-12: a group's page covers the bar, as the Main board's GROUP morph; its + Add sits at the bottom.
  /^\/groups\/[^/]+$/,
];

/** The query that turns a dish's page into Cooked! (cooked.ts's `COOKED_PARAM`). */
const COOKED_DISH = /^\/dishes\/[^/]+$/;

/** Whether the tab bar hides on this screen (`search` is the query, with or without "?"). */
export function tabBarHidden(pathname: string | null | undefined, search?: string | null): boolean {
  if (!pathname) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (TAB_BAR_HIDDEN.some((re) => re.test(path))) return true;
  const query = new URLSearchParams(search ?? "");
  // The shopping run opened from the list's Done shopping (RV-22) is pushed from it.
  if (path === "/pantry/run" && query.get("from") === "list") return true;
  return COOKED_DISH.test(path) && query.get("cooked") === "1";
}

// ── The rail's Quick add ──────────────────────────────────────────

export interface AddAction {
  id: string;
  /** The tile's one word or two (SM-10, the canvas): "Used", "Cooked". */
  label: string;
  /** Where it goes. */
  href: string;
  icon: string;
}

/** What did you buy? (cookpool-masala TM-11): the shopping run with nothing ticked, Scan the receipt first. */
export const BOUGHT_HREF = "/pantry/run?from=list";

/**
 * The desktop rail's Quick add (cookpool-masala TM-4): the ways in, top to bottom (Paid a bill
 * went with the Money pages, SX-2). Used opens /use (the Pantry's search), Cooked /cook, and
 * Bought is "What did you buy?" — the run, with Scan the receipt first (TM-11).
 */
export const PLUS_MENU: readonly AddAction[] = [
  { id: "cook", label: "Cooked", href: "/cook", icon: "CookingPot" },
  { id: "use", label: "Used", href: "/use", icon: "Utensils" },
  { id: "buy", label: "Bought", href: BOUGHT_HREF, icon: "ShoppingBasket" },
];
