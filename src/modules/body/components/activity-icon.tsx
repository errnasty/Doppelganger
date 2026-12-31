import {
  Activity as Pulse,
  Bike,
  Disc3,
  Dumbbell,
  Flower2,
  Footprints,
  Goal,
  HeartPulse,
  Mountain,
  MountainSnow,
  Sailboat,
  Target,
  Volleyball,
  Waves,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { kindOf, type Kind } from "@/modules/body/lib/activity-kind";

type Icon = React.ComponentType<{ className?: string }>;

/** Someone mid-stride, drawn to sit beside the other icons, which have no runner. */
export function Runner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="15.5" cy="4" r="1.75" />
      <path d="M6.5 10.5 9 7.5l4 .5 2.5 3.5 3.5.5" />
      <path d="m13 8-2.5 6 4 2.5V22" />
      <path d="M10.5 14 9 18H4.5" />
    </svg>
  );
}

const ICONS: Record<Kind, Icon> = {
  snow: MountainSnow,
  water: Waves,
  boat: Sailboat,
  run: Runner,
  ride: Bike,
  climb: Mountain,
  walk: Footprints,
  lift: Dumbbell,
  calm: Flower2,
  disc: Disc3,
  field: Goal,
  ball: Volleyball,
  aim: Target,
  cardio: HeartPulse,
  other: Pulse,
};

/** What kind of activity it was, at a glance. Its name is always written beside it. */
export function ActivityBadge({ type, large = false }: { type: string; large?: boolean }) {
  const Icon = ICONS[kindOf(type)];
  return (
    <span
      aria-hidden
      data-tab="body"
      className={cn("tinted-badge grid shrink-0 place-items-center rounded-full text-brand", large ? "h-11 w-11" : "h-9 w-9")}
    >
      <Icon className={large ? "h-6 w-6" : "h-5 w-5"} />
    </span>
  );
}
