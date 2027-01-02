import { requireUser } from "@/lib/auth";
import { todayFor } from "@/lib/profile/timezone";
import { AddBookScreen } from "@/modules/mind/components/books/add-book-screen";

export const metadata = { title: "Add a book" };

export default async function AddBookPage() {
  const { user } = await requireUser();
  return <AddBookScreen today={await todayFor(user.id)} />;
}
