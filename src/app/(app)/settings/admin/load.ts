import "server-only";
import { type About, FEWEST_COUNTED, openedWords, statusOf, weeksActive } from "@/lib/admin/status";
import { errorCounts, errorsThisWeek, everyoneElse, failingMost, visitsSince } from "@/lib/admin/store";
import { mondayOf } from "@/lib/days";
import { hiddenTabs } from "@/lib/flags";
import { report } from "@/lib/problems/report";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import type { Source } from "@/lib/sources";
import { VitalsError } from "@/lib/vitals/client";
import { VISIT_TABS } from "@/lib/visits/store";
import { bodySources } from "@/modules/body";
import { mindSources } from "@/modules/mind";
import { moneySources } from "@/modules/money";
import { setUpSoFar } from "@/modules/start";

/** Files are added by hand, and an alert waiting for its owner to answer isn't broken. */
const NOT_A_CONNECTION = new Set(["files", "uploads"]);
const stopped = (s: Source) => s.state === "problem" && s.id !== "alerts";

async function connectionsOf(userId: string, ownerId: string): Promise<About["connections"]> {
  const read = await Promise.all(
    [
      hiddenTabs().includes("body")
        ? []
        : bodySources(userId, { asService: true }).catch((err) => {
            // Someone who never opened Body has no account there.
            if (err instanceof VitalsError && err.status === 404) return [];
            throw err;
          }),
      moneySources(userId),
      mindSources(userId),
    ].map((asked) =>
      Promise.resolve(asked).catch((err) => {
        report("Admin dashboard: checking connections", err, { userId: ownerId });
        return null;
      }),
    ),
  );
  // Half an answer would look like good news.
  if (read.includes(null)) return null;
  const on = read.flatMap((s) => s ?? []).filter((s) => s.state !== "off" && !NOT_A_CONNECTION.has(s.id));
  return { working: on.filter((s) => !stopped(s)).length, stopped: on.filter(stopped).length };
}

/** The page has already checked that it's the owner asking. */
export async function loadDashboard(ownerId: string) {
  const [timezone, today] = await Promise.all([getTimezone(ownerId), todayFor(ownerId)]);
  const thisWeek = mondayOf(today);
  const [everyone, seen, errors, failing, errorsInAll] = await Promise.all([everyoneElse(), visitsSince(thisWeek), errorCounts(), failingMost(timezone), errorsThisWeek()]);
  const began = seen.reduce((first, v) => (v.week < first ? v.week : first), thisWeek);

  const people = await Promise.all(
    everyone.map(async ({ email, name, userId, invitedOn, joinedOn }) => {
      const [setUp, connections] = userId ? await Promise.all([setUpSoFar(userId), connectionsOf(userId, ownerId)]) : [null, null];
      const weeks = seen.filter((v) => v.userId === userId).map((v) => v.week);
      const about: About = { joined: userId !== null, invitedOn, setUp, connections, errors: (userId && errors.get(userId)) || { week: 0, month: 0 }, weeks };
      return {
        email,
        name,
        joined: about.joined,
        opened: openedWords(about, thisWeek),
        openedThisWeek: weeks.includes(thisWeek),
        status: statusOf(about, today, thisWeek),
        setUp,
        connections,
        errors: about.errors.month,
        weeksActive: weeksActive(weeks, joinedOn && mondayOf(joinedOn) > began ? mondayOf(joinedOn) : began, thisWeek),
      };
    }),
  );
  // Those who need something first, then those who are fine, then those who never came.
  const place = (p: (typeof people)[number]) => (p.status.tone === "help" ? 0 : p.joined ? 1 : 2);
  people.sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));

  const counted = seen.filter((v) => v.week === thisWeek && v.tabs.length > 0);
  return {
    today,
    people,
    errorsInAll,
    failing,
    /** Null while so few are counted that a total would be about one of them. */
    tabs: counted.length < FEWEST_COUNTED ? null : { of: counted.length, used: VISIT_TABS.map((id) => ({ id, n: counted.filter((v) => v.tabs.includes(id)).length })).sort((a, b) => b.n - a.n) },
  };
}
export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
