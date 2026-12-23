/**
 * Home is shown again from the copy Next keeps for a few minutes. Saving with a
 * server action clears that copy; a plain request, such as the one that stores
 * a new brief, doesn't. Whoever makes one says so here, and Home reads its
 * numbers again the next time it's opened.
 */
let stale = false;

export const markHomeStale = () => void (stale = true);

export function takeHomeStale(): boolean {
  const was = stale;
  stale = false;
  return was;
}
