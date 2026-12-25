import { expect, it } from "vitest";
import { replyShape } from "./reply-shape";

it("describes a reply without repeating it", () => {
  expect(replyShape('{"questions": [{"question": "Who is Zoë')).toBe("39 characters, from { to text");
  expect(replyShape("```json\n{}\n```")).toBe("14 characters, from ` to `");
  expect(replyShape("Sorry, I can't.")).toBe("15 characters, from text to punctuation");
  expect(replyShape("  ")).toBe("empty");
});
