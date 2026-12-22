import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSettings, HomeScreen, loadHome } from "@/modules/home";
import { forwardingAddress, getAlerts, getSettings as getMoneySettings, listAccounts } from "@/modules/money";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const { user } = await requireUser();
  if (!(await getSettings(user.id)).setUpAt) redirect("/home/setup");
  const [data, accounts, alerts, money] = await Promise.all([
    loadHome(user.id),
    listAccounts(user.id),
    getAlerts(user.id),
    getMoneySettings(user.id),
  ]);
  // Only whether Money is set up reaches Home, never anything in it.
  const setup = [
    { id: "accounts", label: "Add your accounts", time: "3 minutes", href: "/money/accounts/new", done: accounts.length > 0 },
    ...(forwardingAddress("x") && !money.skipped.includes("alerts")
      ? [{ id: "alerts", label: "Forward your bank's alerts", time: "2 minutes", href: "/money/alerts", done: Boolean(alerts?.lastReceivedAt) }]
      : []),
  ];
  return <HomeScreen data={data} setup={setup} />;
}
