import { requireUser } from "@/lib/auth";
import { getTimezone } from "@/lib/profile/timezone";
import { AlertsScreen, checkAlerts, forwardingAddress } from "@/modules/money";

export const metadata = { title: "Bank alerts" };

export default async function AlertsPage() {
  const { user } = await requireUser();
  const [check, timezone] = await Promise.all([checkAlerts(user.id), getTimezone(user.id)]);
  return (
    <AlertsScreen
      address={check && forwardingAddress(check.token)}
      check={check}
      timezone={timezone}
      available={forwardingAddress("x") !== null}
    />
  );
}
