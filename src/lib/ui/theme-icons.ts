export type IconTheme = "light" | "dark";

/** Which icon the installed app was added with, on this device. */
export const KEPT_ICON_KEY = "app.icon.v1";

/** The same icon or manifest in the other theme's colours: ".../tab-light.svg" and ".../tab-dark.svg". */
export function themedAddress(address: string, theme: IconTheme): string {
  return address.replace(/-(light|dark)(\.[a-z0-9]+)(\?.*)?$/, `-${theme}$2$3`);
}

/**
 * The theme of the icon in the app's manifest. Once installed it stays what it
 * was: Android asks "update this app's icon?" whenever it changes, which would
 * be twice a day for someone whose phone goes dark in the evening.
 */
export function iconTheme(theme: IconTheme, installed: boolean, kept: string | null): IconTheme {
  return installed && (kept === "light" || kept === "dark") ? kept : theme;
}
