import { describe, expect, it } from "vitest";
import { sharedAddress } from "./shared-address";

describe("what another app shared", () => {
  it("takes the address wherever it was put", () => {
    expect(sharedAddress("https://site.example/a?b=1", "", "")).toBe("https://site.example/a?b=1");
    expect(sharedAddress("", "Worth a read: https://site.example/a.", "A")).toBe("https://site.example/a");
    expect(sharedAddress("", "(see https://site.example/a)", "")).toBe("https://site.example/a");
  });
  it("has none when it's only words, or another kind of address", () => {
    expect(sharedAddress("", "just words", "A title")).toBeNull();
    expect(sharedAddress("javascript:alert(1)", "file:///etc/hosts", "")).toBeNull();
  });
});
