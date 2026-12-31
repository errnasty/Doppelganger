import { addDays, daysBetween, dayLabel } from "@/lib/days";
import type { Planning } from "@/lib/vitals/types";
import { loadable, minutesOf, type Around } from "./rules";
import type { Exercise, Session } from "./schema";

/**
 * Where a session stops, however it was asked for. These aren't left to the AI:
 * each is worked out from the person's own figures, after a study. METHOD, at the
 * end, is what the app says about them.
 */

/** One run this much longer than the longest of the last 30 days is where injuries went up. */
export const LONGER = 1.1;
/** With no run in 30 days, a short one. */
const FIRST_RUN_MINUTES = 20;
/** Vitals calls anything under this "Strained". */
const STRAINED = 50;
const LIGHTER = 0.9;
/** About half of what's usual, in the last week before an event. */
const FEW_SETS = 2;
const TAPER_DAYS = 7;
const REST_DAYS = 2;
/** Heavy legs slow running for a day or two. */
const LEG_SETS = 6;

type Planned = Planning["garmin"][number];
const HARD = /interval|tempo|threshold|sprint|speed|hill|race|goal pace|anaerobic|vo2|long/i;
const kilometres = (g: Pick<Planned, "distance">) => (g.distance ? Number.parseFloat(g.distance.replaceAll(",", "")) : 0);

/** Garmin's hard days: by their name, or the longest run of its week. */
export function isHard(run: Planned, garmin: Planned[]): boolean {
  if (run.rest || !/run/.test(run.type ?? "run")) return false;
  if (run.race || HARD.test(run.name ?? "")) return true;
  const near = garmin.filter((g) => !g.rest && Math.abs(daysBetween(g.date, run.date)) < 4);
  return kilometres(run) > 0 && near.length > 1 && near.every((g) => g === run || kilometres(g) < kilometres(run));
}

/** Why today should be an easier day, by last night's figures or the last week's. */
export function strain({ readiness, load, today }: Pick<Around, "readiness" | "load" | "today">): string | null {
  if (readiness?.date === today && readiness.value < STRAINED) return `readiness is ${readiness.value}`;
  if (load.hrv?.state === "low") return `your HRV this week is ${Math.round(load.hrv.now)} ms, under your usual ${Math.round(load.hrv.low)} to ${Math.round(load.hrv.high)}`;
  return null;
}

const again = (s: Session, exercises: Exercise[]): Session => ({ ...s, exercises, minutes: minutesOf(s.kind, exercises) });
const fewer = (exercises: Exercise[]) => exercises.map((e) => ({ ...e, sets: Math.min(e.sets, FEW_SETS) }));

export function withinLimits(day: string, asked: Session, around: Around): { session: Session | null; limit: string | null } {
  const { today, garmin, load, events } = around;
  const event = events.filter((e) => e.day >= day).sort((a, b) => a.day.localeCompare(b.day))[0];
  const left = event ? daysBetween(day, event.day) : null;
  if (left !== null && left <= REST_DAYS) return { session: null, limit: `Rest until your ${event.name} on ${dayLabel(event.day)}.` };

  if (asked.kind === "run") {
    const tired = day === today ? strain(around) : null;
    const longest = load.longest_run_min;
    const most = Math.max(10, Math.floor(longest === null ? FIRST_RUN_MINUTES : longest * LONGER * (tired ? 0.5 : 1)));
    if (asked.minutes <= most) return { session: asked, limit: null };
    const why = tired ? `because ${tired}` : longest === null ? "because you haven’t run in the last 30 days" : `10% over your longest run in the last 30 days, ${longest} min`;
    return { session: { ...asked, minutes: most }, limit: `Run kept to ${most} min, ${why}.` };
  }

  let { exercises } = asked;
  const said: string[] = [];
  const tired = day === today ? strain(around) : null;
  if (tired) {
    const lighter = fewer(exercises).map((e) => ({ ...e, weight_kg: e.weight_kg && loadable(e.weight_kg * LIGHTER) }));
    exercises = lighter;
    said.push(`Lighter today, because ${tired}.`);
  } else if (left !== null && left <= TAPER_DAYS && exercises.some((e) => e.sets > FEW_SETS)) {
    exercises = fewer(exercises);
    said.push(`Fewer sets in the last week before your ${event!.name}.`);
  }
  const next = garmin.find((g) => g.date === addDays(day, 1) && isHard(g, garmin));
  const legs = (list: Exercise[]) => list.filter((e) => e.part === "legs").reduce((sum, e) => sum + e.sets, 0);
  if (next && legs(exercises) > LEG_SETS) {
    let spare = legs(exercises) - LEG_SETS;
    exercises = exercises
      .toReversed()
      .map((e) => {
        if (e.part !== "legs" || spare <= 0) return e;
        const off = Math.min(spare, e.sets);
        spare -= off;
        return { ...e, sets: e.sets - off };
      })
      .toReversed()
      .filter((e) => e.sets > 0);
    said.push(`Leg sets kept to ${LEG_SETS}: Garmin has ${next.name ?? "a hard run"} the next day.`);
  }
  return said.length ? { session: again(asked, exercises), limit: said.join(" ") } : { session: asked, limit: null };
}

/** Garmin's own run, when it's a bigger jump than is safe by the same measure. It stays: they decide. */
export function jump(run: Planned, load: Planning["load"]): string | null {
  const [far, longest] = [kilometres(run), load.longest_run_km];
  if (!far || !longest || run.race || run.activity_id || far <= longest * LONGER) return null;
  return `${Math.round((far / longest - 1) * 100)}% longer than your longest run in the last 30 days, ${longest} km. Injuries rose above 10% in a large study, so ${Math.floor(longest * LONGER * 10) / 10} km is safer.`;
}

/** What each limit rests on. */
export const METHOD: { rule: string; detail: string; source: string; href: string }[] = [
  {
    rule: "Longest run",
    detail: "At most 10% longer than any in the last 30 days",
    source: "Frandsen 2025, 5,205 runners",
    href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110",
  },
  {
    rule: "Low HRV or readiness",
    detail: "2 sets each and about 10% lighter that day, or half the run",
    source: "Vesterinen 2016",
    href: "https://pubmed.ncbi.nlm.nih.gov/26909534/",
  },
  {
    rule: "Legs before a hard run",
    detail: "At most 6 sets the day before",
    source: "Doma 2019",
    href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6548784",
  },
  {
    rule: "Weights",
    detail: "Up 2.5 kg or 5% at most, aiming for 2 reps left in every set",
    source: "Robinson 2024",
    href: "https://doi.org/10.1007/s40279-024-02069-2",
  },
  {
    rule: "Rest between heavy sets",
    detail: "3 min for sets of up to 5 reps, 2 min for up to 8",
    source: "Grgic 2018",
    href: "https://pubmed.ncbi.nlm.nih.gov/28933024/",
  },
  {
    rule: "Rest between lighter sets",
    detail: "90 s, or 1 min without a weight",
    source: "Singer 2024",
    href: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11349676/",
  },
  {
    rule: "Last week before an event",
    detail: "About half the sets, then 2 days of rest",
    source: "Bosquet 2007",
    href: "https://pubmed.ncbi.nlm.nih.gov/17762369/",
  },
  {
    rule: "Lifting for running",
    detail: "Heavy lifts stay in, as they make running easier",
    source: "Llanos-Lagos 2024",
    href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11052887",
  },
];
