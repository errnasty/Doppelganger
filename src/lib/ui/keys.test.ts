import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { isEnter } from "./keys";

const press = (key: string, over: { composing?: boolean; keyCode?: number } = {}) => ({
  key,
  keyCode: over.keyCode ?? 13,
  nativeEvent: { isComposing: over.composing ?? false },
});

describe("isEnter", () => {
  it("accepts a plain Enter", () => expect(isEnter(press("Enter"))).toBe(true));
  it("ignores other keys", () => expect(isEnter(press("a", { keyCode: 65 }))).toBe(false));
  it("ignores the Enter that confirms a word being composed", () => {
    expect(isEnter(press("Enter", { composing: true }))).toBe(false);
    expect(isEnter(press("Enter", { keyCode: 229 }))).toBe(false);
  });
});

// Typing Chinese or Japanese, Enter confirms the word. A field that compares the key
// itself sends or saves half a sentence instead.
it("text fields use isEnter rather than comparing the key", () => {
  // Shortcuts on the whole page, with no text field focused, or with Ctrl/Cmd held.
  const allowed = new Set([
    "modules/mind/components/review/review-view.tsx",
    "modules/mind/components/study/quiz-runner.tsx",
    "modules/mind/components/shell/quick-capture-impl.tsx",
    "modules/mind/components/reader/doc-query-panel.tsx",
  ]);
  const root = join(process.cwd(), "src");
  const offenders = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => relative(root, join(root, f)).replaceAll("\\", "/"))
    .filter((f) => !allowed.has(f) && /\.key === ["']Enter["']/.test(readFileSync(join(root, f), "utf8")));
  expect(offenders).toEqual([]);
});
