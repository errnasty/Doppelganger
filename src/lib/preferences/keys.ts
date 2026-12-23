/** Where this browser keeps preferences: one record for each account, and one for signed-out pages. */
export const RECORD_KEY = "app.preferences.v1";
/** The mode the app was last in, for signed-out pages and for people from before the record. */
export const MODE_KEY = "theme";
export const ACTIVE_USER_KEY = "app.activeUser.v1";

/** Short stable hash of the user id: enough to keep accounts apart in a shared
 *  browser without writing the raw id into it. */
export function userHash(userId: string): string {
  let h = 5381;
  for (let i = 0; i < userId.length; i++) h = ((h << 5) + h + userId.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
