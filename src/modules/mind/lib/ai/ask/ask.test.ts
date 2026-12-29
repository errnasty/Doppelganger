import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/budget", () => ({ recordAiUsage: vi.fn() }));
vi.mock("@/modules/mind/lib/ai/web-answer", () => ({ webAnswerOnce: vi.fn() }));
vi.mock("@/modules/mind/lib/ai/web-search", () => ({ groundFromWeb: vi.fn() }));

import { offerSchema } from "./offer-schema";
import { withOffers, wording, type KeptOffer } from "./offers";
import { claimsOf, plain, quote } from "./quote";
import { createSink } from "./sink";
import { refuseQuery } from "./web";

const id = "e2e00000-0000-4000-8000-000000000001";
const task: KeptOffer = { id, action: "task", text: "Stretch", due: "2026-12-28" };
const found = (itemId: string, text: string) => ({ itemId, title: `Item ${itemId}`, kind: "user_note" as const, score: 0.9, text });

describe("an offer", () => {
  it("says what would happen, when, and where it goes", () => {
    expect(wording(task)).toMatchObject({ title: "Stretch", detail: "Due 28 Dec 2026 · In your Tasks note", go: "Add task" });
    expect(wording({ id, action: "practice", skillId: id, skill: "Piano", day: "2026-12-27", minutes: 90 })).toMatchObject({ title: "1h 30m of Piano" });
  });

  it("says what a change was worked out to be, and keeps what only the card may show from the model", () => {
    const payment: KeptOffer = { id, action: "payment", title: "$12.00 to Corner Cafe", detail: "28 Dec 2026 · Food & drink · My bank", accountId: id, day: "2026-12-28", amount: -12, place: "Corner Cafe", categoryId: null };
    expect(offerSchema.safeParse(payment).success).toBe(true);
    expect(wording(payment)).toMatchObject({ go: "Add payment", detail: expect.stringContaining("My bank") });
    expect(withOffers("Ready.", [payment])).not.toContain("My bank");
    expect(wording({ id, action: "race", title: "Remove your race goal", detail: null, goal: null })).toMatchObject({ go: "Remove goal" });
    expect(offerSchema.safeParse({ id, action: "setting", title: "x", detail: null, setting: "aiModel", value: "x" }).success).toBe(false);
  });

  it("is refused when it isn't one the app makes", () => {
    expect(offerSchema.safeParse(task).success).toBe(true);
    expect(offerSchema.safeParse({ ...task, due: "tonight" }).success).toBe(false);
    expect(offerSchema.safeParse({ id, action: "pay", amount: 5 }).success).toBe(false);
    expect(offerSchema.safeParse({ id, action: "delete", itemId: "x", itemTitle: "All" }).success).toBe(false);
  });

  it("is told to the model with what became of it, as it can't see the cards", () => {
    expect(withOffers("It's ready.", [task])).toBe("It's ready.\n[Card shown: Add task: Stretch (not tapped yet, so nothing is saved)]");
    expect(withOffers("It's ready.", [{ ...task, settled: "done" }])).toContain("it's saved");
    expect(withOffers("Hello")).toBe("Hello");
  });
});

describe("the numbers sources go by", () => {
  it("are shared by the library and the web, and stay the same", () => {
    const sink = createSink();
    expect(sink.item(found("a", "One."))).toBe(1);
    expect(sink.page({ title: "Page", url: "https://a.test" })).toBe(2);
    expect(sink.item(found("b", "Two."))).toBe(3);
    expect(sink.item(found("a", "Three."))).toBe(1);
    expect(sink.page({ title: "Page", url: "https://a.test" })).toBe(2);
    expect(sink.find(1)?.passage).toContain("Three.");
    expect(sink.find(2)).toBeUndefined();
  });
});

describe("the lines an answer went by", () => {
  const passage = "Tides rise twice a day. Spring tides come when the sun and moon line up. Neap tides are the smallest. Boats wait for them.";
  it("are those that say what was claimed", () => {
    const claim = claimsOf("Tides are a daily thing. Spring tides need the sun and moon in line [2].", 2);
    expect(claim).toContain("sun and moon");
    expect(claim).not.toContain("daily");
    const q = quote(passage, claim);
    expect(q.lines.trim()).toBe("Spring tides come when the sun and moon line up.");
    expect(q.before + q.lines + q.after).toBe(passage);
  });
  it("are found for a citation that stands after its sentence, or shares its brackets", () => {
    expect(claimsOf("The sun and moon line up then. [1]", 1)).toContain("line up");
    expect(claimsOf("The sun and moon line up [1, 3].", 3)).toContain("line up");
  });
  it("read without the marks of their formatting", () => {
    expect(plain("## Plan\n- [ ] **Run** with [[Coach|my coach]], see [this](https://a.test)")).toBe("Plan\nRun with my coach, see this");
  });
});

describe("a web search", () => {
  const known = "Resting heart rate 47 bpm. Ran 31.4 km in December 2026. Weight 71.2 kg.";
  it("never holds the person's own figures or an address", () => {
    expect(refuseQuery("is a resting heart rate of 47 good", "Is my heart rate good?", known)).toMatch(/own figures/);
    expect(refuseQuery("news about a@b.test", "news", known)).toMatch(/email/);
    expect(refuseQuery("x ".repeat(100), "x", known)).toMatch(/too long/);
  });
  it("may hold what they typed themselves, and years", () => {
    expect(refuseQuery("is a resting heart rate of 47 good", "Is 47 bpm good?", known)).toBeNull();
    expect(refuseQuery("Singapore marathon December 2026", "When is the marathon?", known)).toBeNull();
  });
});
