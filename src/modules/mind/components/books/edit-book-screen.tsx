"use client";

import { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Screen } from "@/components/screen";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { shrink } from "@/lib/feedback/shrink";
import { removeBook, saveBook, saveBookCover } from "@/modules/mind/actions/books";
import type { BookPage } from "@/modules/mind/lib/books/store";
import { BookForm } from "./book-form";
import { Cover, coverOf } from "./cover";

export function EditBookScreen({ book, today }: { book: BookPage; today: string }) {
  const confirm = useConfirm();
  const { error, pending, save, setError } = useSave();
  const file = useRef<HTMLInputElement>(null);

  async function change(picture: File | undefined) {
    if (!picture) return;
    const small = await shrink(picture).catch(() => null);
    if (!small) return setError("That picture can’t be read here. Try another.");
    const form = new FormData();
    form.set("cover", small, "cover.jpg");
    save(() => saveBookCover(book.id, form));
  }
  async function remove() {
    const sure = await confirm({ title: `Remove ${book.title}?`, body: "Its note goes with it. The time you spent reading it stays counted.", confirmLabel: "Remove", destructive: true });
    if (sure) save(() => removeBook(book.id), "/books");
  }

  return (
    <Screen>
      <Heading level={1}>{`Edit ${book.title}`}</Heading>
      <div className="flex items-center gap-4">
        <Cover src={coverOf(book)} title={book.title} author={book.author} eager className="w-24 shrink-0" />
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label="Cover"
          onChange={(e) => {
            void change(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button label={book.cover ? "Change cover" : "Add a cover"} icon={<ImagePlus className="h-4 w-4" />} isLoading={pending} onClick={() => file.current?.click()} />
      </div>
      {error && <Banner status="error" title={error} />}
      <BookForm
        today={today}
        label="Save"
        from={{ title: book.title, author: book.author ?? "", status: book.status, unit: book.unit, total: book.total, position: book.position, startedOn: book.startedOn, finishedOn: book.finishedOn }}
        onSave={async (details) => {
          const result = await saveBook(book.id, details);
          return result.ok ? { ok: true, data: book.id } : result;
        }}
      />
      <div>
        <Button label="Remove" variant="ghost" isDisabled={pending} onClick={() => void remove()} />
      </div>
    </Screen>
  );
}
