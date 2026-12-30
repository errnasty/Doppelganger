import { expect, it } from "vitest";
import { BodyTooLargeError, readJson } from "./body";

const post = (body: BodyInit, headers = {}) => new Request("http://app.test/", { method: "POST", body, headers, duplex: "half" } as RequestInit);

it("reads JSON, and says null for anything else", async () => {
  expect(await readJson(post('{"a":"é"}'), 100)).toEqual({ a: "é" });
  expect(await readJson(post("not json"), 100)).toBeNull();
  expect(await readJson(new Request("http://app.test/"), 100)).toBeNull();
});

it("stops reading at the limit, whatever length the request gives", async () => {
  await expect(readJson(post("{}", { "content-length": "101" }), 100)).rejects.toThrow(BodyTooLargeError);
  let sent = 0;
  const endless = new ReadableStream({
    pull(c) {
      sent += 1;
      c.enqueue(new Uint8Array(1000));
    },
  });
  await expect(readJson(post(endless), 5000)).rejects.toThrow(BodyTooLargeError);
  expect(sent).toBeLessThan(12);
});
