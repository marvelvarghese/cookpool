/**
 * The dish page's address, alone (dish.ts's, cookpool-native NV-17): Home's
 * and People's rows need only this, and importing it from dish.ts put the
 * dish logic on every tab.
 */

/** The dish page: `/dishes/dsh_…` (the dish maker goes here after cooking). */
export function dishHref(dishId: string): string {
  return `/dishes/${encodeURIComponent(dishId)}`;
}
