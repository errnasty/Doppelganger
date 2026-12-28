import { expect, it, vi } from "vitest";

vi.mock("@/modules/mind/actions/ask-threads", () => ({}));
import { CHART_SENTINEL, FRAME_END, OFFER_SENTINEL, PAGES_SENTINEL, RAGSOURCES_SENTINEL, STATUS_SENTINEL, USAGE_SENTINEL } from "@/modules/mind/lib/ai/stream-markers";
import { answerToMarkdown, readAnswer } from "./message";

const frame = (sentinel: string, payload: unknown) => `${sentinel}${Buffer.from(JSON.stringify(payload)).toString("base64")}${FRAME_END}`;
const source = (n: number) => ({ n, directoryItemId: `item-${n}`, title: `Item ${n}`, kind: "user_note", similarity: 1 });
const page = (n: number) => ({ n, title: `Page ${n}`, url: `https://${n}.test` });

const RAW = [
  frame(STATUS_SENTINEL, { label: "Searching your library…", reading: ["mind"] }),
  frame(RAGSOURCES_SENTINEL, [source(1), source(2)]),
  "Let me check.",
  frame(STATUS_SENTINEL, { label: "Searching the web…", reading: ["ask"] }),
  // Sent whole again, with what the search added.
  frame(RAGSOURCES_SENTINEL, [source(1), source(2)]),
  frame(PAGES_SENTINEL, [page(3), page(4)]),
  frame(OFFER_SENTINEL, { id: "o", action: "folder", name: "Tides" }),
  frame(CHART_SENTINEL, { id: "c", title: "Sleep", area: "body", bars: false, points: [] }),
  frame(STATUS_SENTINEL, { label: "", reading: [] }),
  "\n\nThey line up [2][4].",
  `\n${USAGE_SENTINEL}{"promptTokens":1,"completionTokens":2,"totalTokens":3}`,
].join("");

it("reads an answer with everything that came along", () => {
  const answer = readAnswer(RAW);
  expect(answer.content.trim()).toBe("Let me check.\n\nThey line up [2][4].");
  expect(answer.sources?.map((s) => s.n)).toEqual([2]);
  expect(answer.webSources?.map((s) => s.n)).toEqual([4]);
  expect(answer.offers).toHaveLength(1);
  expect(answer.charts).toHaveLength(1);
  expect(answer.usage?.totalTokens).toBe(3);
  expect(answer.status).toBeUndefined();
  expect(answerToMarkdown({ id: "a", role: "assistant", ...answer })).toContain("[4] Page 4 — https://4.test");
});

it("never shows a piece of a frame while the rest is on its way", () => {
  for (let i = 0; i < RAW.length; i += 7) expect(readAnswer(RAW.slice(0, i)).content).not.toMatch(/<<<|SB_/);
});

it("says where it looked when a search went uncited", () => {
  expect(readAnswer(`${frame(PAGES_SENTINEL, [page(1)])}It opens at nine.`).webSources).toHaveLength(1);
});
