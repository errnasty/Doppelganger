import { requireUser } from "@/lib/auth";
import { FiledScreen, listCategories, listFiled } from "@/modules/money";

export const metadata = { title: "Filed for you" };

export default async function FiledPage() {
  const { user } = await requireUser();
  const [filed, categories] = await Promise.all([listFiled(user.id), listCategories(user.id)]);
  return <FiledScreen filed={filed} categories={categories} />;
}
