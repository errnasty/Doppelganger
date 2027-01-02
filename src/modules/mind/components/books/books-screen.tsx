"use client";

import { useState } from "react";
import NextLink from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Text } from "@astryxdesign/core/Text";
import { Blank } from "@/components/blank";
import { Meter } from "@/components/meter";
import { Screen } from "@/components/screen";
import { fullDay } from "@/lib/days";
import type { Book } from "@/modules/mind/lib/books/store";
import { Cover, coverOf } from "./cover";
import { placeIn, shareOf } from "./words";

const SHELVES = [
  { id: "all", label: "All" },
  { id: "reading", label: "Reading" },
  { id: "finished", label: "Finished" },
  { id: "want", label: "To read" },
] as const;

/** About the first screenful, which shouldn't wait for a scroll. */
const AT_ONCE = 8;

/** Every book as a wall of covers. */
export function BooksScreen({ books }: { books: Book[] }) {
  const [shelf, setShelf] = useState<string>("all");
  const shown = books.filter((b) => shelf === "all" || b.status === shelf);
  return (
    <Screen wide>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>Books</Heading>
        {books.length > 0 && <Button label="Add a book" variant="primary" icon={<Plus className="h-4 w-4" />} href="/books/new" />}
      </div>
      {books.length === 0 ? (
        <Blank
          art="mind"
          icon={BookOpen}
          title="Your books"
          text="Search for a book or light novel you’re reading or have read. It’s kept here with its cover and counts towards Knowledge."
          action={<Button label="Add a book" variant="primary" href="/books/new" />}
        />
      ) : (
        <>
          <SegmentedControl label="Books shown" size="sm" layout="fill" value={shelf} onChange={setShelf}>
            {SHELVES.map((s) => (
              <SegmentedControlItem key={s.id} value={s.id} label={s.label} />
            ))}
          </SegmentedControl>
          {shown.length === 0 && <Text color="secondary">No books here yet.</Text>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-6">
            {shown.map((b, i) => (
              <li key={b.id} className="relative flex flex-col gap-2">
                <Cover src={coverOf(b)} title={b.title} author={b.author} eager={i < AT_ONCE} />
                <div className="flex min-w-0 flex-col gap-1">
                  <NextLink href={`/books/${b.id}`} className="line-clamp-2 font-semibold leading-snug after:absolute after:inset-0 after:rounded-md hover:underline">
                    {b.title}
                  </NextLink>
                  {b.author && <Text type="supporting" color="secondary" maxLines={1}>{b.author}</Text>}
                  <Progress book={b} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Screen>
  );
}

function Progress({ book }: { book: Book }) {
  const share = shareOf(book);
  if (book.status === "want") return <Text type="supporting" color="secondary">To read</Text>;
  if (book.status === "finished") return <Text type="supporting" color="secondary">{book.finishedOn ? `Finished ${fullDay(book.finishedOn)}` : "Finished"}</Text>;
  return (
    <>
      {share !== null && <Meter label={`${book.title}: ${Math.round(share)}% read`} value={share} colour="var(--color-stat-knowledge)" />}
      <Text type="supporting" color="secondary" hasTabularNumbers>{placeIn(book)}</Text>
    </>
  );
}
