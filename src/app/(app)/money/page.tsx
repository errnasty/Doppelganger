import { notFound } from "next/navigation";
import { showUnfinishedTabs } from "@/lib/flags";
import { MoneyScreen } from "@/modules/money";

export default function MoneyPage() {
  if (!showUnfinishedTabs()) notFound();
  return <MoneyScreen />;
}
