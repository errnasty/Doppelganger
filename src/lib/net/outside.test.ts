import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOutside, isPublicAddress, NotPublicError, TooLargeError } from "./outside";

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));

const options = { headers: { Accept: "text/html" }, timeoutMs: 1_000, maxBytes: 100 };
const at = (...addresses: string[]) => lookup.mockResolvedValue(addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
const answers = (...list: Response[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const res of list) fetch.mockResolvedValueOnce(res);
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const to = (location: string) => new Response(null, { status: 302, headers: { location } });

afterEach(() => {
  vi.unstubAllGlobals();
  lookup.mockReset();
});

describe("which addresses are public", () => {
  it.each(["1.1.1.1", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "::ffff:1.1.1.1"])("%s is", (ip) => expect(isPublicAddress(ip)).toBe(true));

  it.each([
    "127.0.0.1", "0.0.0.0", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "255.255.255.255",
    "::1", "::", "fd12:3456::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:a00:1", "64:ff9b::a00:1", "2002:7f00:1::", "not an address",
  ])("%s isn't", (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe("reading a page from outside", () => {
  it("reads one, and says where it ended up", async () => {
    at("1.1.1.1");
    const fetch = answers(to("/new"), new Response("Grüezi", { headers: { etag: "a" } }));
    const page = await fetchOutside("https://example.com/old", options);
    expect(page).toMatchObject({ ok: true, status: 200, url: "https://example.com/new", text: "Grüezi" });
    expect(page.headers.get("etag")).toBe("a");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each(["http://127.0.0.1:8000/", "http://[::1]/", "http://2130706433/", "http://0x7f.1/", "file:///etc/hosts", "ftp://example.com/"])("never asks %s", async (address) => {
    at("1.1.1.1");
    const fetch = answers();
    await expect(fetchOutside(address, options)).rejects.toThrow(NotPublicError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("never asks a name that leads inside, even among others", async () => {
    at("1.1.1.1", "fd12::1");
    const fetch = answers();
    await expect(fetchOutside("http://api.internal/", options)).rejects.toThrow(NotPublicError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("doesn't follow a public page inside", async () => {
    at("1.1.1.1");
    const fetch = answers(to("http://169.254.169.254/latest"));
    await expect(fetchOutside("https://example.com/", options)).rejects.toThrow(NotPublicError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("stops at a page that is too large, or never settles", async () => {
    at("1.1.1.1");
    answers(new Response("x".repeat(101)));
    await expect(fetchOutside("https://example.com/", options)).rejects.toThrow(TooLargeError);
    answers(...Array.from({ length: 6 }, () => to("/again")));
    await expect(fetchOutside("https://example.com/", options)).rejects.toThrow("circles");
  });

  it("hands back a refusal or 'not changed' without its text", async () => {
    at("1.1.1.1");
    answers(new Response("no", { status: 403 }), new Response(null, { status: 304 }));
    expect(await fetchOutside("https://example.com/", options)).toMatchObject({ ok: false, status: 403, text: "" });
    expect(await fetchOutside("https://example.com/", options)).toMatchObject({ ok: false, status: 304 });
  });
});
