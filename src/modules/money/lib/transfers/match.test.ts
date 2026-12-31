import { describe, expect, it } from "vitest";
import { endingIn, onTheWay, pairUp, toBroker, type Half } from "./match";

const half = (id: string, accountId: string, amount: number, more: Partial<Half> = {}): Half => ({
  id, accountId, amount, card: false, currency: "SGD", day: "2026-12-10", said: null, away: false, other: null, ...more,
});

describe("two sides of one move", () => {
  it("are certain when the bank names the other account, or one is filed as a move", () => {
    expect(pairUp([half("a", "bank", -800, { other: "savings" }), half("b", "savings", 800, { day: "2026-12-12", said: "guess" })])).toEqual({ sure: [{ out: "a", into: "b" }], maybe: [] });
    expect(pairUp([half("a", "bank", -800), half("b", "savings", 800, { said: "transfer" })]).sure).toHaveLength(1);
    expect(pairUp([half("a", "bank", -432.1), half("b", "card", 432.1, { card: true })]).sure).toHaveLength(1);
  });

  it("are asked about when only the amount and the day say so", () => {
    expect(pairUp([half("a", "bank", -20), half("b", "savings", 20)])).toEqual({ sure: [], maybe: [{ out: "a", into: "b" }] });
  });

  it("aren't, when anything speaks against it", () => {
    const none = { sure: [], maybe: [] };
    const out = half("a", "bank", -20, { said: "transfer" });
    expect(pairUp([out, half("b", "bank", 20)])).toEqual(none);
    expect(pairUp([out, half("b", "savings", 20.01)])).toEqual(none);
    expect(pairUp([out, half("b", "savings", 20, { currency: "USD" })])).toEqual(none);
    expect(pairUp([out, half("b", "savings", 20, { day: "2026-12-14" })])).toEqual(none);
    // Its owner said it was something else.
    expect(pairUp([out, half("b", "savings", 20, { said: "other" })])).toEqual(none);
    expect(pairUp([half("a", "bank", -20, { said: "guess" }), half("b", "savings", 20)])).toEqual(none);
    // It went to another account, or to a broker.
    expect(pairUp([{ ...out, other: "third" }, half("b", "savings", 20)])).toEqual(none);
    expect(pairUp([{ ...out, away: true }, half("b", "savings", 20)])).toEqual(none);
  });

  it("are asked about when two accounts fit equally well, and the nearer day wins otherwise", () => {
    const out = half("a", "bank", -500, { said: "transfer" });
    expect(pairUp([out, half("b", "savings", 500), half("c", "other", 500)])).toMatchObject({ sure: [], maybe: [{ out: "a" }] });
    expect(pairUp([out, half("b", "savings", 500, { day: "2026-12-12" }), half("c", "other", 500)]).sure).toEqual([{ out: "a", into: "c" }]);
  });

  it("use each payment once", () => {
    const two = [half("a", "bank", -5, { said: "transfer" }), half("b", "bank", -5, { said: "transfer" })];
    const { sure } = pairUp([...two, half("c", "savings", 5), half("d", "savings", 5)]);
    expect(sure).toHaveLength(2);
    expect(new Set(sure.flatMap((p) => [p.out, p.into])).size).toBe(4);
  });
});

it("reads the other account from a bank's file, and nothing else that has dashes", () => {
  expect(endingIn("123-4-567890 : I-BANK")).toBe("7890");
  expect(endingIn("Funds Transfer 123-45678-9")).toBe("6789");
  expect(endingIn("CARD 4111-1111-1111-4242")).toBeNull();
  expect(endingIn("CALL 800-1-23")).toBeNull();
  expect(endingIn("LUNCH")).toBeNull();
});

describe("money on its way", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  it("counts from when it left until it arrives, and never twice", () => {
    expect(onTheWay([{ left: "2026-12-02", arrived: "2026-12-04", amount: 100 }], days)).toEqual([0, 100, 100, 0]);
    expect(onTheWay([{ left: "2026-12-03", arrived: null, amount: 100 }], days)).toEqual([0, 0, 100, 100]);
    expect(onTheWay([{ left: "2026-12-03", arrived: "2026-12-02", amount: 100 }], days)).toEqual([0, -100, 0, 0]);
    expect(onTheWay([{ left: "2026-12-03", arrived: "2026-12-03", amount: 100 }], days)).toEqual([0, 0, 0, 0]);
  });

  it("finds what a broker received, and gives up on what it never reports", () => {
    const received = [{ day: "2026-12-03", amount: 99.5, counted: "2026-12-04" }];
    expect(toBroker([{ day: "2026-12-02", amount: 100 }], received, "2026-12-05")).toEqual([{ left: "2026-12-02", arrived: "2026-12-04", amount: 100 }]);
    expect(toBroker([{ day: "2026-12-04", amount: 300 }], received, "2026-12-05")).toEqual([{ left: "2026-12-04", arrived: null, amount: 300 }]);
    expect(toBroker([{ day: "2026-11-20", amount: 300 }], received, "2026-12-05")).toEqual([]);
  });
});
