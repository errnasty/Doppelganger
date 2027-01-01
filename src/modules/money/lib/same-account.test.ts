import { describe, expect, it } from "vitest";
import { sameAccount } from "./same-account";

const has = (name: string, more = {}) => ({ name, currency: "SGD", last4: [] as string[], closed: false, ...more });
const typed = (name: string, last4: string[] = [], currency = "SGD") => ({ name, last4, currency });

describe("an account that is here already", () => {
  it("is known by its ending, or by its name", () => {
    const all = [has("Savings"), has("Card", { last4: ["1234"] })];
    expect(sameAccount(all, typed(" savings "))?.name).toBe("Savings");
    expect(sameAccount(all, typed("Savings", ["1234"]))?.name).toBe("Card");
  });
  it("prefers the open one of two", () => {
    expect(sameAccount([has("Savings", { closed: true }), has("Savings")], typed("Savings"))?.closed).toBe(false);
    expect(sameAccount([has("Savings", { closed: true })], typed("Savings"))?.closed).toBe(true);
  });
  it("isn't one with another currency, or before anything is typed", () => {
    expect(sameAccount([has("Savings")], typed("Savings", [], "USD"))).toBeUndefined();
    expect(sameAccount([has("Savings")], typed(""))).toBeUndefined();
  });
});
