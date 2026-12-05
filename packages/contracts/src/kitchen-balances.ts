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

// The SplitEco tab (cookpool-shared-kitchen KS-9):
//
//   GET /v1/organizations/{org}/kitchen/spliteco/activity          anyone in the kitchen → KitchenSplitecoActivityResponse
//   GET /v1/organizations/{org}/kitchen/spliteco/payment-handles   anyone in the kitchen → KitchenPaymentHandlesResponse
//
// Activity is the Cookpool-made expenses of the kitchen's SplitEco group
// (`?source=cookpool`), named from the group's roster. Payment handles are
// SplitEco's UPI IDs for the group's members, for Pay UPI. Neither records a
// payment: partner tokens cannot.

/** One person on an activity row: who paid or who used, and how much. */
export interface KitchenActivityPerson {
  splitecoUserId: string;
  displayName: string;
  amountMinor: number;
}

/** One Cookpool-made expense in the kitchen's SplitEco group. */
export interface KitchenSplitecoActivity {
  id: string;
  title: string;
  /** The expense's date (YYYY-MM-DD), or its last change when SplitEco has none. */
  date: string;
  currency: string;
  amountMinor: number;
  /** Who paid (largest first). */
  paidBy: KitchenActivityPerson[];
  /** Who owes a share (largest first), the payer included when they kept one. */
  usedBy: KitchenActivityPerson[];
}

export interface KitchenSplitecoActivityResponse {
  /** Newest first. */
  activity: KitchenSplitecoActivity[];
  /** The caller's SplitEco user id; null when it could not be read. */
  me: string | null;
}

/** A group member's UPI ID in SplitEco. */
export interface KitchenPaymentHandle {
  splitecoUserId: string;
  upiId: string;
}

export interface KitchenPaymentHandlesResponse {
  handles: KitchenPaymentHandle[];
}
