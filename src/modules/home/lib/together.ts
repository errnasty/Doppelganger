import { addDays } from "@/lib/days";

/**
 * Whether two things about someone's days go together: training and that night's
 * sleep, a long night and what gets spent, and so on.
 *
 * Only a few fixed questions are asked. Each compares two kinds of days within
 * the same month, weekdays with weekdays and weekends with weekends, so that a
 * holiday or a payday weekend doesn't pass for a pattern. A shuffle test says
 * how easily chance would do the same, and asking several questions at once
 * raises the bar for each. No AI is involved.
 */

/** One value a day. A day that isn't in the map isn't known. */
export type Series = ReadonlyMap<string, number>;
/** Seconds slept (filed under the morning after), seconds trained, money spent, seconds read. */
export type Days = { asleep: Series; trained: Series; spent: Series; read: Series };

export type Finding = { id: string; text: string; basis: string };
export type Together = {
  findings: Finding[];
  /** How many of the questions had enough days behind them. */
  asked: number;
};

/** Days needed on each side before a question is asked at all. */
const LEAST_DAYS = 20;
const SHUFFLES = 2000;
/** The share of findings that may be chance. */
const FALSE_SHARE = 0.05;
/** Long enough to be training. */
const TRAINED_S = 20 * 60;
const READ_S = 5 * 60;

type Question = {
  id: string;
  /** Whether a day is of the one kind or the other. Null when it isn't known. */
  split: (day: string) => boolean | null;
  outcome: (day: string) => number | null;
  /** Something else to keep equal, beside the month and the kind of day. */
  within?: (day: string) => unknown;
  /** Too small a difference to be worth saying. */
  least: (base: number) => number;
  say: (more: boolean, size: number, base: number) => string;
  sides: [string, string];
};

const minutes = (s: number) => `${Math.round(Math.abs(s) / 60)} minutes`;
const percent = (part: number, whole: number) => `${Math.round((Math.abs(part) / whole) * 100)}%`;

function questions({ asleep, trained, spent, read }: Days): Question[] {
  const known = (series: Series, day: string) => series.get(day) ?? null;
  const middle = median([...asleep.values()]);
  const didTrain = (day: string) => {
    const s = known(trained, day);
    return s === null ? null : s >= TRAINED_S;
  };
  const sleptLong = (day: string) => {
    const s = known(asleep, day);
    return s === null ? null : s >= middle;
  };
  const didRead = (day: string) => {
    const s = known(read, day);
    return s === null ? null : s >= READ_S;
  };
  const nightAfter = (day: string) => known(asleep, addDays(day, 1));
  // One very big day counts as a big day, not as a month of them.
  const most = quantile([...spent.values()].filter((v) => v > 0), 0.9);
  const spending = (day: string) => {
    const s = known(spent, day);
    return s === null ? null : Math.min(s, most);
  };
  const tenMinutes = () => 600;
  const tenth = (base: number) => base * 0.1;
  return [
    {
      id: "training-sleep",
      split: didTrain,
      outcome: nightAfter,
      least: tenMinutes,
      say: (more, size) => `On nights after you train, you sleep about ${minutes(size)} ${more ? "longer" : "less"}.`,
      sides: ["with training", "without"],
    },
    {
      id: "sleep-training",
      split: sleptLong,
      outcome: (day) => {
        const did = didTrain(day);
        return did === null ? null : Number(did);
      },
      // Training every other day, and sleeping longer after it, would otherwise read as long nights putting someone off.
      within: (day) => didTrain(addDays(day, -1)),
      least: () => 0.1,
      say: (more, size, base) =>
        `After a longer night you train ${more ? "more" : "less"} often: on ${percent(base + size, 1)} of days, against ${percent(base, 1)} after a shorter one.`,
      sides: ["after a longer night", "after a shorter one"],
    },
    {
      id: "training-spending",
      split: didTrain,
      outcome: spending,
      least: tenth,
      say: (more, size, base) => `On days you train, you spend about ${percent(size, base)} ${more ? "more" : "less"}.`,
      sides: ["with training", "without"],
    },
    {
      id: "sleep-spending",
      split: sleptLong,
      outcome: spending,
      least: tenth,
      say: (more, size, base) => `After a longer night, you spend about ${percent(size, base)} ${more ? "more" : "less"}.`,
      sides: ["after a longer night", "after a shorter one"],
    },
    {
      id: "reading-sleep",
      split: didRead,
      outcome: nightAfter,
      least: tenMinutes,
      say: (more, size) => `On nights after you read here, you sleep about ${minutes(size)} ${more ? "longer" : "less"}.`,
      sides: ["with reading", "without"],
    },
  ];
}

export function findTogether(days: Days): Together {
  const all = [...new Set(Object.values(days).flatMap((s) => [...s.keys()]))].sort();
  const tested = questions(days).flatMap((q) => {
    const groups = new Map<string, Row[]>();
    for (const day of all) {
      const [yes, value] = [q.split(day), q.outcome(day)];
      if (yes === null || value === null) continue;
      const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
      const key = `${day.slice(0, 7)} ${weekend} ${q.within?.(day)}`;
      groups.set(key, [...(groups.get(key) ?? []), { yes, value }]);
    }
    // A month with only one kind of day has nothing to compare.
    const usable = [...groups.values()].filter((g) => g.some((r) => r.yes) && g.some((r) => !r.yes));
    const rows = usable.flat();
    const yes = rows.filter((r) => r.yes).length;
    if (Math.min(yes, rows.length - yes) < LEAST_DAYS) return [];
    const { size, base } = compare(usable);
    return [{ q, size, base, yes, no: rows.length - yes, p: chanceOf(usable, size) }];
  });

  // Benjamini-Hochberg: the more questions, the surer each answer has to be.
  const ranked = tested.sort((a, b) => a.p - b.p);
  const last = ranked.findLastIndex((t, i) => t.p <= (FALSE_SHARE * (i + 1)) / ranked.length);
  return {
    asked: ranked.length,
    findings: ranked
      .slice(0, last + 1)
      .filter((t) => Math.abs(t.size) >= t.q.least(t.base))
      .map(({ q, size, base, yes, no }) => ({
        id: q.id,
        text: q.say(size > 0, size, base),
        basis: `${yes} days ${q.sides[0]}, ${no} ${q.sides[1]}`,
      })),
  };
}

type Row = { yes: boolean; value: number };
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** How much higher the "yes" days are, group by group, and what the "no" days come to. */
function compare(groups: Row[][]): { size: number; base: number } {
  let [size, base, weight] = [0, 0, 0];
  for (const g of groups) {
    const no = mean(g.filter((r) => !r.yes).map((r) => r.value));
    size += (mean(g.filter((r) => r.yes).map((r) => r.value)) - no) * g.length;
    base += no * g.length;
    weight += g.length;
  }
  return { size: size / weight, base: base / weight };
}

/** How often shuffling the days within each group gives a difference at least this big. */
function chanceOf(groups: Row[][], size: number): number {
  const random = seeded(groups.length * 7919 + groups.flat().length);
  const drawn = groups.map((g) => {
    const values = Float64Array.from(g, (r) => r.value);
    return { values, yes: g.filter((r) => r.yes).length, sum: values.reduce((a, b) => a + b, 0) };
  });
  const weight = groups.flat().length;
  const reach = Math.abs(size) * (1 - 1e-9);
  let asBig = 0;
  for (let i = 0; i < SHUFFLES; i++) {
    let total = 0;
    for (const { values, yes, sum } of drawn) {
      // Drawing the "yes" days at random settles the others too.
      let picked = 0;
      for (let j = 0; j < yes; j++) {
        const k = j + Math.floor(random() * (values.length - j));
        const value = values[k];
        values[k] = values[j];
        values[j] = value;
        picked += value;
      }
      total += (picked / yes - (sum - picked) / (values.length - yes)) * values.length;
    }
    if (Math.abs(total / weight) >= reach) asBig++;
  }
  return (asBig + 1) / (SHUFFLES + 1);
}

/** The same "random" numbers every time, so an answer doesn't change on a reload. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(values: number[], q: number): number {
  const sorted = values.sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
}
const median = (values: number[]) => quantile(values, 0.5);

/** Longer without a single payment than this, and the payments are missing rather than zero. */
const QUIET_DAYS = 7;

/** Days between payments are days nothing was spent, unless the gap is too long to be true. */
export function fillSpending(paid: Series): Series {
  const known = [...paid.keys()].sort();
  const all = new Map(paid);
  for (let i = 1; i < known.length; i++) {
    const between: string[] = [];
    for (let day = addDays(known[i - 1], 1); day < known[i]; day = addDays(day, 1)) between.push(day);
    if (between.length <= QUIET_DAYS) for (const day of between) all.set(day, 0);
  }
  return all;
}

/** Reading is counted from the first day there was any, up to and including `to`. */
export function fillReading(read: Series, to: string): Series {
  const all = new Map(read);
  const first = [...read.keys()].sort()[0];
  if (first) for (let day = first; day <= to; day = addDays(day, 1)) if (!all.has(day)) all.set(day, 0);
  return all;
}
