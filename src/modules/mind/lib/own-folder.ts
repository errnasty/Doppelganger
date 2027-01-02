import { sql, type SQL } from "drizzle-orm";
import { directoryFolders, directoryItems, folders } from "@/modules/mind/db/schema";

/**
 * A folder someone picked, looked up as the row is written: theirs, or none.
 * Part of the write itself, so it costs no extra trip to the database.
 */
export function ownFolder(userId: string, id: string | null | undefined, table: typeof directoryFolders | typeof folders = directoryFolders): SQL<string | null> | null {
  return id ? sql<string | null>`(select f.id from ${table} f where f.id = ${id}::uuid and f.user_id = ${userId}::uuid)` : null;
}

/** The same for an item of their library. */
export function ownItem(userId: string, id: string | null | undefined): SQL<string | null> | null {
  return id ? sql<string | null>`(select i.id from ${directoryItems} i where i.id = ${id}::uuid and i.user_id = ${userId}::uuid)` : null;
}
