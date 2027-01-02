import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { askMessages } from "@/modules/mind/db/schema";

/** Longer than doing what was offered may take, so one that was cut off can be tapped again. */
const TAKEN_MS = 3 * 60_000;
type Done = { ok: true; href?: string } | { ok: false; error: string };

// On globalThis, so every copy of this file the app is bundled into shares it.
const KEY = Symbol.for("doppelganger.offers");
const shared = globalThis as { [KEY]?: Map<string, Promise<Done>> };
const underWay = (shared[KEY] ??= new Map());

/**
 * Does what was offered once, however often it's tapped. A second tap while it
 * is being done gets the first one's answer. So does one afterwards, as the
 * kept offer says what became of it. It is marked as taken first, for a tap
 * that reaches another copy of the app, as while a new version starts.
 */
export function doOnce(userId: string, messageId: string, offerId: string, work: () => Promise<Done>): Promise<Done> {
  const key = `${userId}:${messageId}:${offerId}`;
  const doing = underWay.get(key);
  if (doing) return doing;
  const now = take(userId, messageId, offerId)
    .then(async (answer) => {
      if (answer) return answer;
      const change = (to: object) => changeOffer(userId, messageId, offerId, to);
      try {
        const done = await work();
        await change(done.ok ? { settled: "done", ...(done.href && { href: done.href }) } : {});
        return done;
      } catch (err) {
        await change({}).catch(() => {});
        throw err;
      }
    })
    .finally(() => underWay.delete(key));
  underWay.set(key, now);
  return now;
}

/** Marks an offer as being done, or answers with why it needn't be. An answer that wasn't kept has nothing to mark. */
async function take(userId: string, messageId: string, offerId: string): Promise<Done | null> {
  return db.transaction(async (tx) => {
    const mine = and(eq(askMessages.id, messageId), eq(askMessages.userId, userId));
    const [message] = await tx.select({ offers: askMessages.offers }).from(askMessages).where(mine).for("update");
    const kept = message?.offers.find((o) => o.id === offerId);
    if (!kept) return null;
    if (kept.settled === "done") return { ok: true, href: kept.href };
    if (kept.takenAt && Date.now() - kept.takenAt < TAKEN_MS) return { ok: false, error: "That's being done already. Look again in a moment." };
    await tx.update(askMessages).set({ offers: withChange(offerId, { takenAt: Date.now() }) }).where(mine);
    return null;
  });
}

const withChange = (offerId: string, change: object) =>
  sql`(select coalesce(jsonb_agg(case when o->>'id' = ${offerId} then (o - 'takenAt') || ${JSON.stringify(change)}::jsonb else o end order by i), '[]'::jsonb)
    from jsonb_array_elements(${askMessages.offers}) with ordinality as x(o, i))`;

/** Changes one offer where it is kept, which is then no longer being done, and leaves the others beside it as they are. */
export async function changeOffer(userId: string, messageId: string, offerId: string, change: object): Promise<void> {
  await db
    .update(askMessages)
    .set({ offers: withChange(offerId, change) })
    .where(and(eq(askMessages.id, messageId), eq(askMessages.userId, userId)));
}
