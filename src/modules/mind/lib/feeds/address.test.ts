import { describe, expect, it } from "vitest";
import { feedAddress } from "./address";

describe("feedAddress", () => {
  it("completes what people actually type", () => {
    expect(feedAddress("example.com/feed")).toBe("https://example.com/feed");
    expect(feedAddress("  https://example.com/rss?x=1 ")).toBe("https://example.com/rss?x=1");
    expect(feedAddress("feed://example.com/rss")).toBe("https://example.com/rss");
  });
  it("turns away what isn't an address", () => {
    for (const text of ["", "the verge", "verge", "ftp://example.com/feed", "javascript://example.com/%0Aalert(1)"]) expect(feedAddress(text)).toBeNull();
  });
});
