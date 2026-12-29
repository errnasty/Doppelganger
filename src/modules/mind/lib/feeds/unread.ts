import { sql, type SQL } from "drizzle-orm";
import { articles } from "@/modules/mind/db/schema";

/** An article nobody opened stops waiting after this long. It stays under All. */
export const UNREAD_DAYS = 14;

/**
 * What "Unread" shows and counts. A window, and not a change to the articles:
 * marking thousands read would have the clean-up delete them, make a vector for
 * each, and look as if someone had read every one. Dated by the article, or by
 * when it came in if it has no date.
 */
export const isWaiting = (): SQL => sql`(${articles.readStatus} = 'unread' and (
  ${articles.publishDate} > now() - make_interval(days => ${UNREAD_DAYS})
  or (${articles.publishDate} is null and ${articles.createdAt} > now() - make_interval(days => ${UNREAD_DAYS}))
))`;
