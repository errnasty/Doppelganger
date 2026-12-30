import { JSONParseError, TypeValidationError } from "ai";
import { describe as suite, expect, it } from "vitest";
import { describe, newCode, redact, UNEXPLAINED } from "./describe";
import { detailsText, explain, reportFromBrowser } from "./browser";
import { group } from "./group";
import { missingSettings } from "@/lib/setup-check";

const dbError = (code: string, message: string, more = {}) =>
  Object.assign(new Error("Failed query: insert into money (amount) values ($1)\nparams: 8123.55,ada@example.com"), {
    cause: Object.assign(new Error(message), { code, ...more }),
  });

suite("a connection that went", () => {
  it.each(["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed", "network error", "Connection closed."])(
    "is no fault of the app's: %s",
    (words) => {
      expect(reportFromBrowser("Saving", new TypeError(words))).toBeNull();
      expect(explain("Saving", new TypeError(words))).toMatchObject({ code: null });
    },
  );

  it("says to look first when the server had begun to answer", () => {
    expect(explain("Saving", new TypeError("network error")).reason).toMatch(/^The connection dropped before the answer arrived/);
    expect(explain("Saving", new TypeError("Failed to fetch")).reason).toMatch(/^The server can't be reached/);
  });
});

suite("describing an error", () => {
  it("names the table and constraint, and leaves out the values", () => {
    const { reason, detail } = describe(
      dbError("23505", "duplicate key value violates unique constraint", { table_name: "tags", detail: "Key (name)=(diary) exists" }),
    );
    expect(reason).toBe(UNEXPLAINED);
    expect(detail).toContain("23505");
    expect(detail).toContain("table tags");
    expect(detail).not.toMatch(/8123|ada@|diary/);
  });

  it.each([
    [dbError("42P01", 'relation "problems" does not exist'), "The database is missing an update."],
    [dbError("57014", "canceling statement due to statement timeout"), "It took too long."],
    [Object.assign(new Error("connect"), { code: "ECONNREFUSED" }), "A server it depends on can't be reached."],
    [Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }), "A server it depends on can't be reached."],
    [new DOMException("The operation timed out", "TimeoutError"), "It took too long."],
    [Object.assign(new Error("invalid x-api-key"), { statusCode: 401 }), "The AI service refused this server's key."],
    [Object.assign(new Error("Failed after 3 attempts"), { lastError: { statusCode: 429 } }), "The AI service is busy or out of credit."],
    [Object.assign(new Error("Insufficient credits"), { statusCode: 402 }), "The AI service is out of credit."],
    [Object.assign(new Error("No endpoints found"), { statusCode: 404 }), "The AI service no longer offers this model."],
    ["just text", UNEXPLAINED],
    [undefined, UNEXPLAINED],
  ])("explains %s", (err, reason) => expect(describe(err).reason).toBe(reason));

  it("survives an error that causes itself", () => {
    const err = new Error("loop");
    err.cause = err;
    expect(describe(err).detail).toContain("loop");
  });
});

suite("redacting", () => {
  it.each([
    ["postgres://app:hunter22@db.example:5432/x", "hunter22"],
    ["sent to ada@example.com", "ada@"],
    ["Bearer abcdef123456", "abcdef"],
    ["token=1234abcd5678", "1234abcd"],
    ["jwt eyJhbGciOi.eyJzdWIi.sig", "eyJ"],
    ["Incorrect API key provided: sk-ant-REDACTED", "sk-ant"],
    ['invalid input syntax for type numeric: "8123.55"', "8123"],
    ["card 4111111111111111 declined", "4111"],
  ])("%s", (text, secret) => expect(redact(text)).not.toContain(secret));

  it("keeps what a person needs to debug", () => {
    const text = "GET /stats/strength answered 503 for 0d5e1c9a-1f2b-4c3d-8e4f-123456789abc at 14:03";
    expect(redact(text)).toBe(text);
  });
});

it("codes are short and have no lookalike letters", () => {
  for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
});

it("groups the same problem, whatever its reference", () => {
  const row = (code: string, place = "Body") => ({ code, place, message: `It broke. Reference ${code}.` });
  const rows = group([row("AAA222"), row("BBB333"), row("CCC444", "Money")]);
  expect(rows.map((r) => [r.code, r.times])).toEqual([["AAA222", 2], ["CCC444", 1]]);
});

it("copies as plain text", () => {
  const text = detailsText({ code: "ABC234", at: new Date(0), place: "Body", message: "It broke.", detail: null, screen: "/body", version: "1a2b3c4" });
  expect(text).toBe("Problem ABC234, 1970-01-01T00:00:00.000Z\nBody: It broke.\nScreen: /body, version 1a2b3c4");
});

it("says what a missing setting turns off, never its value", () => {
  expect(missingSettings({ VITALS_API_URL: "https://secret.example" }).join()).not.toContain("secret");
  expect(missingSettings({ VAPID_PUBLIC_KEY: "x", VAPID_SUBJECT: "x" })).toContain("The evening reminder is off: VAPID_PRIVATE_KEY not set");
});

suite("an AI reply that couldn't be read", () => {
  const PRIVATE = 'My knee "hurts"\nand rent is 1,234';
  it("is never repeated, wherever in the error it is", () => {
    const parse = new JSONParseError({ text: PRIVATE, cause: new SyntaxError(`Unexpected token 'M', "${PRIVATE.slice(0, 10)}"... is not valid JSON`) });
    const shape = new TypeValidationError({ value: { note: PRIVATE }, cause: new Error("Expected a list") });
    for (const err of [parse, shape, new Error("No object generated", { cause: parse }), new Error("No object generated", { cause: shape })]) {
      const { reason, detail } = describe(err);
      for (const word of ["knee", "hurts", "rent", "1,234"]) expect(reason + detail).not.toContain(word);
    }
    // What went wrong is still there.
    expect(describe(shape).detail).toContain("Expected a list");
  });
});
