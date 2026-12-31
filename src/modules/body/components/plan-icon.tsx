import { Check, Dumbbell, Home } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Item } from "@/modules/body/lib/plan/rules";
import { Runner } from "./activity-icon";

/** What kind of session it is, or a tick once it's done. The app's own are in the tab's colour, Garmin's in ink. */
export function PlanIcon({ item, className }: { item: Item; className?: string }) {
  const Icon = item.status === "done" ? Check : !item.own ? (/run/.test(item.planned.type ?? "run") ? Runner : Dumbbell) : { gym: Dumbbell, home: Home, run: Runner }[item.session.kind];
  return <Icon aria-hidden className={cn("h-5 w-5 shrink-0", item.own && "text-brand", item.status && "opacity-50", className)} />;
}
