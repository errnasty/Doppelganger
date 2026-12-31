import { redirect } from "next/navigation";
import { creditTodo } from "@/lib/ai/credit-todo";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { reportsTodo } from "@/lib/feedback/store";
import { hiddenTabs } from "@/lib/flags";
import { managesPeople, waitingTodo } from "@/lib/people/list";
import { report } from "@/lib/problems/report";
import { onHome } from "@/lib/preferences/home";
import { DEFAULTS, parseRecord } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { hasBodyData } from "@/lib/vitals/types";
import { getSettings, HomeScreen, loadHome } from "@/modules/home";
import { forwardingAddress, getAlerts, getSettings as getMoneySettings, listAccounts } from "@/modules/money";
import { GuideCard, loadGuide, Shot } from "@/modules/start";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const { user, sampleOf } = await requireUser();
  if (!(await getSettings(user.id)).setUpAt) redirect("/welcome");
  // The frame around this page has read the same settings already.
  const saved = parseRecord((await getUserSettings(user.id)).preferences);
  const [data, accounts, alerts, money, credit, waiting, reports] = await Promise.all([
    loadHome(user.id, onHome((saved?.preferences ?? DEFAULTS).home)),
    listAccounts(user.id),
    getAlerts(user.id),
    getMoneySettings(user.id),
    isOwner(user.email) ? creditTodo(user.id) : null,
    managesPeople(user.email) ? waitingTodo().catch((err) => void report("Home: people waiting", err, { userId: user.id })) : null,
    isOwner(user.email) ? reportsTodo(sampleOf ?? user.id).catch((err) => void report("Home: feedback", err, { userId: user.id })) : null,
  ]);
  const guide = await loadGuide(user.id, sampleOf !== null, {
    skill: data.skills.length > 0,
    // Typed in by hand counts as well, which only the stats can tell.
    workout: data.bodyOff ? null : Boolean(data.body && (hasBodyData(data.body.garmin) || data.body.stats.strength.coverage)),
    account: accounts.length > 0,
  });
  // What there is still to set up in Money. Its figures come from loadHome.
  const setup = [
    { id: "accounts", label: "Add your accounts", time: "3 minutes", href: "/money/accounts/new", done: accounts.length > 0 },
    ...(forwardingAddress("x") && !money.skipped.includes("alerts")
      ? [{ id: "alerts", label: "Forward your bank's alerts", time: "2 minutes", href: "/money/alerts", done: Boolean(alerts?.lastReceivedAt) }]
      : []),
  ];
  return <HomeScreen data={data} todos={[waiting, reports, credit].filter((t) => !!t)} setup={setup} guide={guide && <GuideCard guide={guide} pictures={Object.fromEntries(guide.cards.map((c) => [c.id, <Shot key={c.id} lesson={c.id} small />]))} />} unavailable={hiddenTabs()} />;
}
