import { describe, expect, it } from "vitest";
import { bandPath, flowOf, layoutFlow } from "./flow";

const money = (id: string | null, amount: number) => ({ id, amount, refund: false });
const add = (list: { amount: number }[]) => list.reduce((n, s) => n + s.amount, 0);

describe("the cash flow picture", () => {
  it("shows what was left over", () => {
    const flow = flowOf([money("salary", 3000), money("gift", 100)], [money("food", 400), money("rent", 1500)])!;
    expect(flow.ins.map((n) => n.id)).toEqual(["salary", "gift"]);
    expect(flow.outs.map((n) => [n.kind, n.id, n.amount])).toEqual([
      ["category", "rent", 1500],
      ["category", "food", 400],
      ["left", null, 1200],
    ]);
  });

  it("shows what came out of savings when more went out than in", () => {
    const flow = flowOf([], [money("food", 40)])!;
    expect(flow.ins).toEqual([{ key: "before", kind: "before", id: null, amount: 40 }]);
    expect(flow.outs).toHaveLength(1);
  });

  it("gathers the smallest, and still adds up", () => {
    const flow = flowOf([money("salary", 100)], Array.from({ length: 11 }, (_, i) => money(String(i), i + 1)))!;
    expect(flow.outs).toHaveLength(9);
    expect(flow.outs.at(-2)).toMatchObject({ kind: "rest", of: 4, amount: 10 });
    expect(add(flow.outs)).toBe(add(flow.ins));
    // Eight need no gathering.
    expect(flowOf([], Array.from({ length: 8 }, (_, i) => money(String(i), 1)))!.outs).toHaveLength(8);
  });

  it("is nothing when nothing moved", () => expect(flowOf([], [])).toBeNull());

  it("never lets two labels touch, and joins every band to the middle bar", () => {
    const flow = flowOf([money("salary", 5000)], [money("rent", 4000), ...["a", "b", "c", "d", "e"].map((id) => money(id, 0.5))])!;
    const l = layoutFlow(flow, { ins: 2.75, outs: 1.75 });
    for (const side of [l.ins, l.outs]) {
      side.forEach((n, i) => {
        expect(n.slotHeight).toBeGreaterThanOrEqual(1.75);
        expect(n.height).toBeGreaterThan(0.1);
        expect(n.slot).toBeGreaterThanOrEqual(i ? side[i - 1].slot + side[i - 1].slotHeight : 0);
      });
      expect(side.at(-1)!.slot + side.at(-1)!.slotHeight).toBeLessThanOrEqual(l.height + 1e-9);
      expect(side[0].meets).toBeCloseTo(l.middle.top);
      expect(side.at(-1)!.meets + side.at(-1)!.band).toBeCloseTo(l.middle.top + l.middle.height);
    }
  });

  it("draws a closed band", () => expect(bandPath(0, 1, 2, 10, 3, 2)).toBe("M0.000 1.000C5.000 1.000 5.000 3.000 10.000 3.000V5.000C5.000 5.000 5.000 3.000 0.000 3.000Z"));
});
