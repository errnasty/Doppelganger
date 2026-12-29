/**
 * The amount someone typed into search, or null when it isn't one. "23.60" is
 * exactly that; "23" is anything from 23.00 to 23.99.
 */
export function amountIn(search: string): { from: number; below: number } | null {
  const typed = search.trim().replace(/^[-−+]?\s*(?:S\$|\$)?\s*/, "");
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.\d{1,2})?$/.test(typed)) return null;
  const from = Number(typed.replace(/,/g, ""));
  if (!typed.includes(".")) return { from, below: from + 1 };
  // "23.6" could still become 23.65.
  return { from, below: from + (/\.\d$/.test(typed) ? 0.1 : 0.01) };
}
