/** What someone typed as a site's address, made whole. Null when it can't be one. */
export function feedAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1].toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https" && scheme !== "feed") return null;
  try {
    const url = new URL(scheme === "feed" ? text.replace(/^feed/i, "https") : scheme ? text : `https://${text}`);
    return url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}
