import { afterEach, describe, expect, it, vi } from "vitest";
import { bySite } from "@/modules/mind/lib/rss/sync";
import { pauseFor } from "@/modules/mind/lib/rss/parser";
import { whyNot } from "./broken";
import { feedLinks, findAddress } from "./find-address";
import { readable } from "./unfollow";

vi.mock("@/lib/db", () => ({ db: {} }));
afterEach(() => vi.unstubAllGlobals());

describe("whyNot", () => {
  it("tells a feed that's gone from one that's only busy", () => {
    expect(whyNot("Status code 404")).toMatchObject({ passing: false, why: expect.stringContaining("moved or closed") });
    expect(whyNot("Status code 403").passing).toBe(false);
    expect(whyNot("Status code 429").passing).toBe(true);
    expect(whyNot("Status code 503").passing).toBe(true);
    expect(whyNot("Timed out after 15000ms").passing).toBe(true);
    expect(whyNot("fetch failed").why).toContain("couldn't be reached");
    expect(whyNot("Feed not recognized as RSS 1 or 2.").why).toContain("no feed");
  });
});

describe("readable", () => {
  it("keeps the words and the paragraphs, not the markup", () => {
    expect(readable("<h2>Tides &amp; time</h2><p>The <b>moon</b>\n pulls.</p><script>x()</script><ul><li>One</li><li>Two</li></ul>")).toBe("Tides & time\n\nThe moon pulls.\n\nOne\n\nTwo");
  });
});

describe("bySite", () => {
  it("keeps one site's feeds together", () => {
    const list = ["https://a.test/1", "https://b.test/1", "https://a.test/2", "nonsense"].map((url) => ({ url }));
    expect(bySite(list).map((s) => s.map((f) => f.url))).toEqual([["https://a.test/1", "https://a.test/2"], ["https://b.test/1"], ["nonsense"]]);
  });
});

describe("pauseFor", () => {
  it("waits as long as the site asks, but not forever", () => {
    const now = Date.parse("2026-12-24T00:00:00Z");
    expect(pauseFor("5", now)).toBe(5_000);
    expect(pauseFor("Thu, 24 Dec 2026 00:00:08 GMT", now)).toBe(8_000);
    expect(pauseFor("3600", now)).toBe(15_000);
    expect(pauseFor(null, now)).toBe(2_000);
    expect(pauseFor("soon", now)).toBe(2_000);
  });
});

describe("findAddress", () => {
  const page = `<html><head><link rel="stylesheet" href="/a.css">
    <link rel="alternate" type="application/rss+xml" href="/new/rss.xml">
    <link rel="alternate" type="application/atom+xml" href="https://b.test/atom">
    <link rel="alternate" hreflang="de" href="/de"></head></html>`;

  it("reads the feeds a page names", () => {
    expect(feedLinks(page, "https://a.test/section/")).toEqual(["https://a.test/new/rss.xml", "https://b.test/atom"]);
  });

  it("offers the first address that really has a feed, and never the broken one", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string | URL) => {
      asked.push(String(url));
      if (String(url) === "https://a.test/") return new Response(page);
      if (String(url) === "https://b.test/atom") return new Response(`<rss version="2.0"><channel><title>New home</title><link>https://a.test</link></channel></rss>`);
      return new Response("", { status: 404 });
    });
    const feed = { url: "https://a.test/new/rss.xml", siteUrl: "https://a.test/" };
    expect(await findAddress(feed)).toEqual({ url: "https://b.test/atom", title: "New home" });
    expect(asked).not.toContain(feed.url);
  });

  it("finds nothing when the site has nothing", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await findAddress({ url: "https://a.test/rss", siteUrl: null })).toBeNull();
  });
});
