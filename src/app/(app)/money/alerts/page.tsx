import { requireUser } from "@/lib/auth";
import { AlertsScreen, forwardingAddress, getAlerts } from "@/modules/money";

export const metadata = { title: "Bank alerts" };

export default async function AlertsPage() {
  const { user } = await requireUser();
  const alerts = await getAlerts(user.id);
  return (
    <AlertsScreen
      address={alerts && forwardingAddress(alerts.token)}
      code={alerts?.gmailCode ?? null}
      link={alerts?.gmailLink ?? null}
      receiving={!!alerts?.lastReceivedAt}
      available={forwardingAddress("x") !== null}
    />
  );
}
