import { db } from "@/lib/db";
import { brokerConnections } from "@/modules/money/db/schema";
import { syncBroker } from "@/modules/money/lib/ibkr/sync";
import { syncTiger, tigerPeople } from "@/modules/money/lib/tiger/sync";

/** Every connection of everyone, one after another. One failure stops no other. */
export async function syncAllBrokers() {
  const ibkr = (await db.select({ userId: brokerConnections.userId }).from(brokerConnections)).map((r) => r.userId);
  const work = [...ibkr.map((id) => () => syncBroker(id)), ...(await tigerPeople()).map((id) => () => syncTiger(id))];
  let failed = 0;
  for (const sync of work) if (!(await sync()).ok) failed++;
  return { connections: work.length, failed };
}
