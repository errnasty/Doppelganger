import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasBodyData } from "@/lib/vitals/types";
import { getSettings, HomeScreen, loadHome } from "@/modules/home";
import { forwardingAddress, getAlerts, getSettings as getMoneySettings, listAccounts } from "@/modules/money";
import { GuideCard, loadGuide } from "@/modules/start";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const { user, sampleOf } = await requireUser();
  if (!(await getSettings(user.id)).setUpAt) redirect("/welcome");
  const [data, accounts, alerts, money] = await Promise.all([
    loadHome(user.id),
    listAccounts(user.id),
    getAlerts(user.id),
    getMoneySettings(user.id),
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
  return <HomeScreen data={data} setup={setup} guide={guide && <GuideCard guide={guide} />} />;
}
