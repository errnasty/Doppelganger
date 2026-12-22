import { notFound } from "next/navigation";
import { showUnfinishedTabs } from "@/lib/flags";
import { BodyScreen } from "@/modules/body";

export default function BodyPage() {
  if (!showUnfinishedTabs()) notFound();
  return <BodyScreen />;
}
