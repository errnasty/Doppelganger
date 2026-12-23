import { describe, expect, it } from "vitest";
import { twinOf } from "./match";

const held = (more: object) => ({
  id: "h",
  day: "2026-05-10",
  amount: -12.5,
  originalAmount: null,
  originalCurrency: null,
  merchant: "Corner Stall",
  source: "manual" as const,
  subject: null,
  ...more,
});
const paid = { day: "2026-05-10", amount: -12.5, original: null, merchant: "Corner Stall", subject: "Card alert" };

describe("the same payment from two places", () => {
  it("is sure about one typed in or in a file on the day", () => {
    expect(twinOf(paid, [held({ merchant: "lunch" })])).toEqual({ id: "h", sure: true });
    expect(twinOf(paid, [held({ source: "file" })])).toEqual({ id: "h", sure: true });
  });

  it("asks when the name or the day is off", () => {
    expect(twinOf(paid, [held({ source: "file", merchant: "Other Stall" })])).toEqual({ id: "h", sure: false });
    expect(twinOf(paid, [held({ day: "2026-05-11" })])).toEqual({ id: "h", sure: false });
    expect(twinOf(paid, [held({ day: "2026-05-12" })])).toBeNull();
    expect(twinOf(paid, [held({ amount: -12.51 })])).toBeNull();
  });

  it("knows two coffees from one coffee told twice", () => {
    expect(twinOf(paid, [held({ source: "email", subject: "Card alert" })])).toBeNull();
    expect(twinOf(paid, [held({ source: "email", subject: "PayNow alert" })])).toEqual({ id: "h", sure: false });
  });

  it("compares what was charged abroad, never the estimate", () => {
    const abroad = { ...paid, amount: -11.62, original: { amount: -9, currency: "USD" } };
    expect(twinOf(abroad, [held({ amount: -11.9, originalAmount: -9, originalCurrency: "USD" })])?.id).toBe("h");
    expect(twinOf(abroad, [held({ amount: -11.62 })])).toBeNull();
  });

  it("takes the surest, then the closest", () => {
    const found = twinOf(paid, [held({ id: "near", day: "2026-05-11" }), held({ id: "sure" })]);
    expect(found).toEqual({ id: "sure", sure: true });
  });
});
