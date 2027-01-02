import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isId } from "@/lib/ids";
import { todayFor } from "@/lib/profile/timezone";
import { BookScreen } from "@/modules/mind/components/books/book-screen";
import { getBook } from "@/modules/mind/lib/books/store";

export const metadata = { title: "Book" };

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const { id } = await params;
  const [book, today] = await Promise.all([isId(id) ? getBook(user.id, id) : null, todayFor(user.id)]);
  if (!book) notFound();
  return <BookScreen book={book} today={today} />;
}
