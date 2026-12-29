import { beforeEach, expect, it, vi } from "vitest";
import { daysLeft, isLow, lasting, usualDay } from "./credit";
import { usd } from "./dollars";
import { billed, chargeIn, spendOn, spentSoFar } from "./spend";

const kept: unknown[][] = [];
vi.mock("./spend-store", () => ({ addSpend: async (...given: unknown[]) => void kept.push(given) }));
beforeEach(() => void (kept.length = 0));

const usage = { prompt_tokens: 9000, completion_tokens: 400, cost: 0.00031 };
const streamed = (parts: string[]) =>
  new Response(new ReadableStream({ start: (c) => (parts.forEach((p) => c.enqueue(new TextEncoder().encode(p))), c.close()) }), {
    headers: { "Content-Type": "text/event-stream" },
  });

it("writes down a streamed answer's price, wherever its pieces are cut, and passes it on whole", async () => {
  const all = `data: {"choices":[{"delta":{"content":"the \\"usage\\" of é"}}]}\n\ndata: ${JSON.stringify({ choices: [], usage })}\n\ndata: [DONE]\n\n`;
  const text = await spendOn("ask", async () => {
    const said = await billed(streamed([all.slice(0, 80), all.slice(80, 130), all.slice(130)])).text();
    expect(spentSoFar()).toBe(0.00031);
    // The same question's second call.
    await billed(Response.json({ usage })).json();
    expect(spentSoFar()).toBeCloseTo(0.00062);
    return said;
  }, { question: true });
  expect(text).toBe(all);
  const charge = { cost: 0.00031, input: 9000, output: 400 };
  await vi.waitFor(() => expect(kept).toEqual([["ask", charge, 1], ["ask", charge, 0]]));
});

it("files background work under the rest, and a refusal nowhere", async () => {
  await billed(Response.json({ usage })).json();
  await billed(Response.json({ usage }, { status: 402 })).json();
  await billed(Response.json({ usage: { prompt_tokens: 1 } })).json();
  await vi.waitFor(() => expect(kept).toHaveLength(1));
  expect(kept[0][0]).toBe("other");
  expect(chargeIn("data: [DONE]")).toBeNull();
});

it("says how long the credit lasts", () => {
  const credit = { left: 4.5, today: 0.05, week: 0.3, month: 2.9 };
  const now = new Date("2026-12-29T05:00:00Z");
  expect(usualDay(credit, [{ cost: 9 }], now)).toBeCloseTo(0.1);
  // Today isn't over, so it says nothing about a usual day.
  expect(usualDay(credit, [{ cost: 0.1 }, { cost: 0.3 }, { cost: 0.2 }, { cost: 9 }], now)).toBeCloseTo(0.2);
  expect(daysLeft(4.5, 0.1)).toBe(45);
  expect(daysLeft(4.5, 0)).toBeNull();
  expect(daysLeft(null, 1)).toBeNull();
  expect([isLow(4.5, 45), isLow(0.5, 400), isLow(4, 5), isLow(0.05, null), isLow(null, null)]).toEqual([false, false, true, true, false]);
  expect([0, 1, 13, 90, 900].map(lasting)).toEqual(["less than a day", "1 day", "13 days", "3 months", "over a year"]);
});

it("names small amounts in cents", () => {
  expect([0, 4.5, 0.0123, 0.00031, 0.000001].map(usd)).toEqual(["US$0.00", "US$4.50", "US$0.01", "0.031 US cents", "under 0.001 US cents"]);
});
