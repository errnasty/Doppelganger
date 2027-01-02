import type { Book } from "@/modules/mind/lib/books/store";

const ONE = { pages: "page", chapters: "chapter" } as const;
export const nameOf = (unit: Book["unit"]) => (unit === "pages" ? "Page" : "Chapter");

/** "Page 120 of 592", or "Chapter 1,810" for one that goes on. */
export function placeIn({ unit, position, total }: Pick<Book, "unit" | "position" | "total">): string {
  if (!position) return total ? `${total.toLocaleString("en-GB")} ${total === 1 ? ONE[unit] : unit}` : "Not started";
  return `${nameOf(unit)} ${position.toLocaleString("en-GB")}${total ? ` of ${total.toLocaleString("en-GB")}` : ""}`;
}

export const shareOf = ({ position, total }: Pick<Book, "position" | "total">) => (total ? Math.min(100, (100 * position) / total) : null);
