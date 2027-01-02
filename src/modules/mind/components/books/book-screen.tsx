"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Meter } from "@/components/meter";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { useSave } from "@/components/use-save";
import { addDays, dayLabel, fullDay } from "@/lib/days";
import { finishBook, logReading, removeReading, saveBookNote } from "@/modules/mind/actions/books";
import type { BookPage } from "@/modules/mind/lib/books/store";
import { Cover, coverOf } from "./cover";
import { nameOf, placeIn, shareOf } from "./words";

type IsoDate = NonNullable<DateInputProps["value"]>;

export function BookScreen({ book, today }: { book: BookPage; today: string }) {
  const { error, pending, save } = useSave();
  const share = shareOf(book);
  const dates = [book.startedOn && `Started ${fullDay(book.startedOn)}`, book.status === "finished" && (book.finishedOn ? `Finished ${fullDay(book.finishedOn)}` : "Finished")].filter(Boolean);
  return (
    <Screen>
      <div className="flex items-start gap-4">
        <Cover src={coverOf(book)} title={book.title} author={book.author} eager className="w-28 shrink-0 sm:w-36" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Heading level={1}>{book.title}</Heading>
          {book.author && <Text color="secondary">{book.author}</Text>}
          {book.status === "want" ? (
            <Text color="secondary">To read</Text>
          ) : (
            <>
              {share !== null && <Meter thick label={`${Math.round(share)}% read`} value={share} colour="var(--color-stat-knowledge)" />}
              <Text hasTabularNumbers>{placeIn(book)}</Text>
              {dates.map((d) => (
                <Text key={d as string} type="supporting" color="secondary">{d}</Text>
              ))}
            </>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {book.status === "reading" && <Button label="Mark as finished" variant="secondary" isDisabled={pending} onClick={() => save(() => finishBook(book.id))} />}
            <Button label="Edit" variant="ghost" href={`/books/${book.id}/edit`} />
          </div>
        </div>
      </div>
      {error && <Banner status="error" title={error} />}
      {book.status !== "finished" && <LogReading key={book.position} book={book} today={today} />}
      {book.days.length > 0 && <Days book={book} today={today} />}
      <Note book={book} />
    </Screen>
  );
}

function LogReading({ book, today }: { book: BookPage; today: string }) {
  const { error, pending, saved, save } = useSave();
  const [to, setTo] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [day, setDay] = useState(today);
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Log reading</Heading>
      <Card padding={4}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(() => logReading(book.id, { to: to ?? book.position, minutes: minutes!, day }), undefined, { tick: true });
          }}
        >
          <div className="grid grid-cols-2 gap-4 [&>*]:min-w-0">
            <NumberInput label={`${nameOf(book.unit)} reached`} min={book.position} max={100_000} step={1} placeholder={String(book.position)} value={to} onChange={setTo} />
            <NumberInput label="Time spent" units="min" min={1} max={1440} step={1} value={minutes} onChange={setMinutes} />
            <div className="col-span-2">
              <DateInput label="Day" width="100%" format={fullDay} min={addDays(today, -30) as IsoDate} max={today as IsoDate} value={day as IsoDate} onChange={(v) => v && setDay(v)} />
            </div>
          </div>
          {error && <Banner status="error" title={error} />}
          <SaveButton type="submit" label="Save reading" variant="primary" pending={pending} saved={saved} />
        </form>
      </Card>
    </section>
  );
}

function Days({ book, today }: { book: BookPage; today: string }) {
  const { error, pending, save } = useSave();
  const unit = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? book.unit.slice(0, -1) : book.unit}`;
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>Reading days</Heading>
      {error && <Banner status="error" title={error} />}
      <ul className="flex flex-col divide-y divide-border">
        {book.days.map((d) => (
          <li key={d.day} className="flex min-h-11 items-center gap-3 py-1">
            <Text className="flex-1">{d.day === today ? "Today" : dayLabel(d.day)}</Text>
            <Text color="secondary" hasTabularNumbers>{[d.amount ? unit(d.amount) : null, `${Math.round(d.seconds / 60)} min`].filter(Boolean).join(" · ")}</Text>
            <Button label={`Remove the reading of ${fullDay(d.day)}`} isIconOnly icon={<Trash2 className="h-4 w-4" />} variant="ghost" size="sm" className="tap-area" isDisabled={pending} onClick={() => save(() => removeReading(book.id, d.day))} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Note({ book }: { book: BookPage }) {
  const { error, pending, saved, save } = useSave();
  const [note, setNote] = useState(book.note);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveBookNote(book.id, note), undefined, { tick: true });
      }}
    >
      <Heading level={2}>Note</Heading>
      <TextArea label="Note" isLabelHidden rows={4} value={note} onChange={setNote} />
      {error && <Banner status="error" title={error} />}
      <div>
        <SaveButton type="submit" label="Save note" pending={pending} saved={saved} />
      </div>
    </form>
  );
}
