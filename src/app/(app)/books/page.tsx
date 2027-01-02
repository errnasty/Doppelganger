import { requireUser } from "@/lib/auth";
import { BooksScreen } from "@/modules/mind/components/books/books-screen";
import { listBooks } from "@/modules/mind/lib/books/store";

export const metadata = { title: "Books" };

export default async function BooksPage() {
  const { user } = await requireUser();
  return <BooksScreen books={await listBooks(user.id)} />;
}
