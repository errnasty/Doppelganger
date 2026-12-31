import { describe, expect, it } from "vitest";
import { budgetColour } from "./budget";

describe("budgetColour", () => {
  it("is the tab's own, then amber close to the limit, then red past it", () => {
    expect(budgetColour(0, 100)).toBe("var(--color-accent)");
    expect(budgetColour(89.99, 100)).toBe("var(--color-accent)");
    expect(budgetColour(90, 100)).toBe("hsl(var(--star))");
    expect(budgetColour(100, 100)).toBe("hsl(var(--star))");
    expect(budgetColour(100.01, 100)).toBe("hsl(var(--destructive))");
  });
  it("has nothing to warn about when a budget of nothing is untouched", () => {
    expect(budgetColour(0, 0)).toBe("var(--color-accent)");
    expect(budgetColour(1, 0)).toBe("hsl(var(--destructive))");
  });
});
