import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCover, findBooks } from "./find";

const fetched = vi.fn();
vi.stubGlobal("fetch", fetched);
afterEach(() => fetched.mockReset());
const answers = (docs: unknown[]) => Response.json({ docs });

// As Open Library answers "shadow slave" and "mushoku tensei".
const SHADOW = { key: "/works/OL1W", title: "Shadow Slave, Book 1", author_name: ["Guiltythree"], first_publish_year: 2024, editions: { docs: [{ key: "/books/OL1M", title: "Shadow Slave, Book 1: Child of Shadows", cover_i: 15173101, number_of_pages: 592 }] } };
const TENSEI = { key: "/works/OL2W", title: "無職転生", author_name: ["Rifujin na Magonote", "Shirotaka", "Someone"], cover_i: 3, number_of_pages_median: 250, editions: { docs: [{ key: "/books/OL2M", title: "Mushoku Tensei: Jobless Reincarnation" }] } };

describe("finding a book", () => {
  it("names and pictures it as its English edition is, light novels too", async () => {
    fetched.mockResolvedValue(answers([SHADOW, TENSEI, { key: "/works/OL3W", title: "Bare" }]));
    expect(await findBooks("shadow slave")).toEqual([
      { key: "/books/OL1M", title: "Shadow Slave, Book 1: Child of Shadows", author: "Guiltythree", year: 2024, coverId: 15173101, pages: 592 },
      { key: "/books/OL2M", title: "Mushoku Tensei: Jobless Reincarnation", author: "Rifujin na Magonote, Shirotaka", year: null, coverId: 3, pages: 250 },
      { key: "/works/OL3W", title: "Bare", author: null, year: null, coverId: null, pages: null },
    ]);
  });
  it("looks an ISBN up as one", async () => {
    fetched.mockImplementation(async () => answers([]));
    await findBooks("978-0-14-044913-6");
    expect(new URL(fetched.mock.calls[0][0]).searchParams.get("q")).toBe("isbn:9780140449136");
  });
  it("asks again when the connection drops, and gives up after three", async () => {
    fetched.mockRejectedValueOnce(new Error("reset")).mockResolvedValueOnce(answers([]));
    expect(await findBooks("x y")).toEqual([]);
    fetched.mockReset().mockRejectedValue(new Error("reset"));
    await expect(findBooks("x y")).rejects.toThrow("reset");
    expect(fetched).toHaveBeenCalledTimes(3);
  });
});

describe("a cover", () => {
  it("is a picture or nothing", async () => {
    fetched.mockResolvedValueOnce(new Response(new Uint8Array([0xff, 0xd8, 0xff, 1])));
    expect(await fetchCover(7, "L")).toHaveLength(4);
    fetched.mockResolvedValueOnce(new Response("<html>"));
    expect(await fetchCover(7, "L")).toBeNull();
    fetched.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await fetchCover(7, "L")).toBeNull();
  });
});
