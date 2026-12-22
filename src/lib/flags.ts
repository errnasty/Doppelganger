/**
 * Whether to show tabs that aren't built yet (Body, Money). On in development;
 * in production only when SHOW_UNFINISHED_TABS=true, so a half-built tab can
 * ship without anyone meeting it.
 */
export function showUnfinishedTabs(): boolean {
  const flag = process.env.SHOW_UNFINISHED_TABS;
  return flag ? flag === "true" : process.env.NODE_ENV !== "production";
}
