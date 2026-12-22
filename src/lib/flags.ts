export type HideableTab = "body" | "money";

/**
 * Tabs left out of the navigation. Body needs a Vitals server to read from, so
 * it stays hidden until VITALS_API_URL is set. A tab still being built is shown
 * in development, and in production only with SHOW_UNFINISHED_TABS=true.
 */
export function hiddenTabs(): HideableTab[] {
  const flag = process.env.SHOW_UNFINISHED_TABS;
  const showUnfinished = flag ? flag === "true" : process.env.NODE_ENV !== "production";
  const hidden: HideableTab[] = [];
  if (!process.env.VITALS_API_URL) hidden.push("body");
  if (!showUnfinished) hidden.push("money");
  return hidden;
}
