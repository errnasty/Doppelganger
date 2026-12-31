import type { Account } from "@/modules/money/store";

/** The accounts money can move to or from by hand: not the broker's own, nor closed ones. */
export const movable = (accounts: Account[], from: { id: string; currency: string }) =>
  accounts.filter((a) => a.id !== from.id && !a.closed && !a.fromBroker && a.currency === from.currency);
