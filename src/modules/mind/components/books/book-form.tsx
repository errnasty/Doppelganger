"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { TextInput } from "@astryxdesign/core/TextInput";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { fullDay } from "@/lib/days";
import type { Result } from "@/lib/problems/action";
import type { BookInput } from "@/modules/mind/actions/books";

type IsoDate = NonNullable<DateInputProps["value"]>;

/** What is known about a book and how far someone is in it. */
export function BookForm({
  from,
  today,
  label,
  onSave,
}: {
  from: BookInput;
  today: string;
  label: string;
  /** Answers with the book's ID. */
  onSave: (book: BookInput) => Promise<Result<string>>;
}) {
  const { error, pending, saved, save } = useSave();
  const [book, setBook] = useState(from);
  const set = (change: Partial<BookInput>) => setBook((b) => ({ ...b, ...change }));
  const chapters = book.unit === "chapters";
  const day = (name: string, value: string | null, onChange: (v: string | null) => void) => (
    <DateInput label={name} isOptional hasClear width="100%" format={fullDay} max={today as IsoDate} value={(value ?? undefined) as IsoDate | undefined} onChange={(v) => onChange(v ?? null)} />
  );
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => onSave(book), (id) => `/books/${id}`, { tick: true });
      }}
    >
      <TextInput label="Title" value={book.title} onChange={(title) => set({ title })} />
      <TextInput label="Author" isOptional value={book.author} onChange={(author) => set({ author })} />
      <RadioList label="Status" value={book.status} onChange={(status) => set({ status: status as BookInput["status"], finishedOn: status === "finished" ? (book.finishedOn ?? today) : null })}>
        <RadioListItem value="reading" label="Reading" />
        <RadioListItem value="finished" label="Finished" />
        <RadioListItem value="want" label="To read" />
      </RadioList>
      <RadioList
        label="Counted in"
        value={book.unit}
        // A book's pages say nothing about its chapters.
        onChange={(unit) => unit !== book.unit && set({ unit: unit as BookInput["unit"], total: unit === from.unit ? from.total : null, position: unit === from.unit ? from.position : 0 })}
      >
        <RadioListItem value="pages" label="Pages" description="Printed books, e-books and light novel volumes" />
        <RadioListItem value="chapters" label="Chapters" description="Web novels, finished or still going" />
      </RadioList>
      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <NumberInput label={chapters ? "Chapters so far" : "Number of pages"} isOptional hasClear min={1} max={100_000} step={1} value={book.total} onChange={(total) => set({ total })} />
        {book.status === "reading" && (
          <NumberInput label={chapters ? "Last chapter read" : "Last page read"} min={0} max={100_000} step={1} value={book.position} onChange={(position) => set({ position: position ?? 0 })} />
        )}
        {book.status !== "want" && day("Started", book.startedOn, (startedOn) => set({ startedOn }))}
        {book.status === "finished" && day("Finished", book.finishedOn, (finishedOn) => set({ finishedOn }))}
      </div>
      {error && <Banner status="error" title={error} />}
      {/* Never disabled: a number only commits when its field loses focus. */}
      <SaveButton type="submit" label={label} variant="primary" size="lg" pending={pending} saved={saved} />
    </form>
  );
}
