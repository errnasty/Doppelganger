import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isId } from "@/lib/ids";
import { todayFor } from "@/lib/profile/timezone";
import { EditBookScreen } from "@/modules/mind/components/books/edit-book-screen";
import { getBook } from "@/modules/mind/lib/books/store";

export const metadata = { title: "Edit a book" };

export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const { id } = await params;
  const [book, today] = await Promise.all([isId(id) ? getBook(user.id, id) : null, todayFor(user.id)]);
  if (!book) notFound();
  return <EditBookScreen book={book} today={today} />;
}
