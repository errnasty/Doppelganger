/** The settings Ask may offer to change, and where each is kept. All of them only change how the app looks. */
export const SETTING_FIELDS = {
  light_or_dark: ["appearance", "mode"],
  palette: ["appearance", "palette"],
  tab_colours: ["appearance", "tabColours"],
  high_contrast: ["appearance", "highContrast"],
  reduce_motion: ["appearance", "reduceMotion"],
  symbol_art: ["appearance", "symbolArt"],
  spacing: ["appearance", "density"],
  corners: ["appearance", "corners"],
  text_size: ["appearance", "textSize"],
  reading_size: ["reading", "size"],
  reading_font: ["reading", "font"],
} as const;
export type SettingName = keyof typeof SETTING_FIELDS;
export const SETTING_NAMES = Object.keys(SETTING_FIELDS) as [SettingName, ...SettingName[]];
