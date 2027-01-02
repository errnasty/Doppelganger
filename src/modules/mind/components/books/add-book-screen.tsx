"use client";

import { useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Screen } from "@/components/screen";
import { explainFailure } from "@/lib/problems/browser";
import { addBook, searchBooks } from "@/modules/mind/actions/books";
import type { Found } from "@/modules/mind/lib/books/find";
import { BookForm } from "./book-form";
import { Cover } from "./cover";

const thumb = (b: Found) => b.coverId && `/api/books/found/${b.coverId}`;

/** Finds a book online, or takes one typed in, and asks how far along it is. */
export function AddBookScreen({ today }: { today: string }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [chosen, setChosen] = useState<Found | "hand" | null>(null);
  const top = useRef<HTMLDivElement>(null);

  function choose(book: Found | "hand" | null) {
    setChosen(book);
    top.current?.scrollIntoView({ block: "center" });
  }
  function search(e: React.FormEvent) {
    e.preventDefault();
    startSearch(async () => {
      setError(null);
      const result = await searchBooks(query).catch((err) => ({ ok: false as const, error: explainFailure("Searching", err) }));
      if (result.ok) setFound(result.data);
      else setError(result.error);
    });
  }

  const book = chosen === "hand" ? null : chosen;
  return (
    <Screen>
      <div ref={top}>
        <Heading level={1}>Add a book</Heading>
      </div>
      {chosen ? (
        <>
          {book && (
            <div className="flex items-center gap-4">
              <Cover src={thumb(book) || null} title={book.title} author={book.author} eager className="w-24 shrink-0" />
              <div className="flex min-w-0 flex-col items-start gap-1">
                <Text weight="semibold">{book.title}</Text>
                <Text color="secondary">{[book.author, book.year].filter(Boolean).join(", ")}</Text>
              </div>
            </div>
          )}
          <BookForm
            key={book?.key ?? "hand"}
            today={today}
            label="Add book"
            from={{ title: book?.title ?? query, author: book?.author ?? "", status: "reading", unit: "pages", total: book?.pages ?? null, position: 0, startedOn: null, finishedOn: null }}
            onSave={(details) => addBook(details, book && { key: book.key, coverId: book.coverId })}
          />
          <Button label="Choose another" variant="ghost" onClick={() => choose(null)} />
        </>
      ) : (
        <>
          <search>
            <form onSubmit={search} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextInput label="Title, author or ISBN" placeholder="Shadow Slave" hasAutoFocus hasAutoCorrect={false} enterKeyHint="search" value={query} onChange={setQuery} />
              </div>
              <Button type="submit" label="Search" variant="primary" icon={<Search className="h-4 w-4" />} isLoading={searching} />
            </form>
          </search>
          {error && <Banner status="error" title={error} />}
          <div role="status" className={found ? undefined : "sr-only"}>
            {found && <Text color="secondary">{found.length ? `${found.length} found on Open Library` : "Nothing found on Open Library"}</Text>}
          </div>
          {found && found.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {found.map((b) => (
                <li key={b.key}>
                  <button type="button" onClick={() => choose(b)} className="flex w-full items-center gap-4 rounded-md py-3 text-left hover:bg-accent">
                    <Cover src={thumb(b) || null} title={b.title} author={null} small className="w-14 shrink-0" />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{b.title}</span>
                      <span className="text-sm text-muted-foreground">{[b.author, b.year, b.pages && `${b.pages} pages`].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button label="Add one by hand" variant={found ? "secondary" : "ghost"} onClick={() => choose("hand")} />
        </>
      )}
    </Screen>
  );
}
