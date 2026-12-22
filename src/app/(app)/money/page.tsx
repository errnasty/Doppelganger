import { notFound } from "next/navigation";
import { hiddenTabs } from "@/lib/flags";
import { MoneyScreen } from "@/modules/money";

export default function MoneyPage() {
  if (hiddenTabs().includes("money")) notFound();
  return <MoneyScreen />;
}
