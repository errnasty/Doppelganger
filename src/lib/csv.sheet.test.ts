import { expect, it } from "vitest";
import { parseCsv, sheet } from "./csv";

it("comes back as it went out, and never as a formula", () => {
  const rows = [["Name", "Amount"], ['Say "hi", twice\nplease', -4.5], ["=1+1", 2], ["-5 off", null]];
  expect(parseCsv(sheet(rows))).toEqual([["Name", "Amount"], ['Say "hi", twice\nplease', "-4.5"], ["'=1+1", "2"], ["'-5 off", ""]]);
});
