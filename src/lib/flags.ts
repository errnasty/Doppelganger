export type HideableTab = "body";

/**
 * Tabs left out of the navigation. Body reads from a Vitals server, so it stays
 * hidden until VITALS_API_URL says where that is.
 */
export function hiddenTabs(): HideableTab[] {
  return process.env.VITALS_API_URL ? [] : ["body"];
}
