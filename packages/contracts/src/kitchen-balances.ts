// A kitchen's balances, read from SplitEco (cookpool-on-spliteco SX-7, design §6).
//
//   GET /v1/organizations/{org}/kitchen/spliteco/balances   anyone in the kitchen → KitchenBalancesResponse
//
// Money lives in SplitEco: this is its `GET …/groups/{id}/balances` for the
// kitchen's group, seen from the caller. Cookpool has no settle up; "Open in
// SplitEco" (`splitecoUrl`) is where people settle. When SplitEco can't be
// reached the route answers 503 `unavailable` and the screen says so.

/** An amount in one currency, in minor units. */
export interface KitchenBalanceAmount {
  currency: string;
  amountMinor: number;
}

/** One person's net in the kitchen's group: positive is owed to them, negative they owe. */
export interface KitchenBalancePerson {
  /** Their SplitEco user id. */
  splitecoUserId: string;
  /** Their Cookpool `usr_…`, when they have a Cookpool account. */
  subjectId: string | null;
  displayName: string;
  /** The caller. */
  isMe: boolean;
  net: KitchenBalanceAmount[];
}

/** What the caller and one other person owe each other, as SplitEco suggests settling. */
export interface KitchenBalanceWithYou {
  splitecoUserId: string;
  subjectId: string | null;
  displayName: string;
  /** `you_owe`: the caller pays them; `owes_you`: they pay the caller. */
  direction: "you_owe" | "owes_you";
  currency: string;
  amountMinor: number;
}

export interface KitchenBalances {
  /** What the caller owes in all, per currency (positive amounts); [] when nothing. */
  youOwe: KitchenBalanceAmount[];
  /** What the caller is owed in all, per currency (positive amounts); [] when nothing. */
  youAreOwed: KitchenBalanceAmount[];
  /** Who the caller settles with, and how much. */
  withYou: KitchenBalanceWithYou[];
  /** Everyone in the group with their net, the caller first. */
  people: KitchenBalancePerson[];
  /** Open in SplitEco: the kitchen's group there; null when the app's address is not configured. */
  splitecoUrl: string | null;
}

export interface KitchenBalancesResponse {
  balances: KitchenBalances;
}
