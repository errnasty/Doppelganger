import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { askMessages } from "@/modules/mind/db/schema";
import type { KeptOffer } from "./offers";

/** An offer as it was kept with its answer, if the answer was kept. */
export async function keptOffer(userId: string, messageId: string, offerId: string): Promise<KeptOffer | undefined> {
  const [message] = await db
    .select({ offers: askMessages.offers })
    .from(askMessages)
    .where(and(eq(askMessages.id, messageId), eq(askMessages.userId, userId)))
    .limit(1);
  return message?.offers.find((o) => o.id === offerId);
}
