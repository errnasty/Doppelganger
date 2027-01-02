// Pretends to be Open Library: search, and covers by number, in its own shapes.
import { Buffer } from "node:buffer";

const BOOKS = [
  { key: "/works/OL1W", title: "Shadow Slave, Book 1", author_name: ["Guiltythree"], first_publish_year: 2024, cover_i: 101, editions: { docs: [{ key: "/books/OL1M", title: "Shadow Slave, Book 1: Child of Shadows", cover_i: 101, number_of_pages: 592 }] } },
  { key: "/works/OL2W", title: "Shadow of the Coast", author_name: ["B. Writer"], first_publish_year: 1999, cover_i: 404, number_of_pages_median: 210 },
];
/** A dark blue pixel, which is a cover as far as a browser is concerned. */
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwGAmCMqCAAAAABJRU5ErkJggg==", "base64");

/**
 * @param {URL} url
 * @returns {{ json: object } | { picture: Buffer } | null}
 */
export function library(url) {
  const path = url.pathname.slice("/library".length);
  if (path === "/search.json") {
    const asked = url.searchParams.get("q").toLowerCase();
    return { json: { docs: BOOKS.filter((b) => b.title.toLowerCase().includes(asked)) } };
  }
  return /^\/b\/id\/101-[ML]\.jpg$/.test(path) ? { picture: PIXEL } : null;
}
