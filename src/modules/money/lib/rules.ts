export type Rule = { contains: string; merchant: string | null; categoryId: string | null };

/** The most specific rule that matches, so "GRAB FOOD" beats "GRAB". */
export function matchRule<T extends Rule>(description: string, rules: T[]): T | undefined {
  const text = description.toLowerCase();
  return rules
    .filter((r) => text.includes(r.contains.toLowerCase()))
    .sort((a, b) => b.contains.length - a.contains.length)[0];
}

/**
 * A readable name from a bank's text: "GRAB* A-7QX2 SINGAPORE SGP" → "Grab".
 * Only strips what is certainly not a name; a rule can always say better.
 */
export function tidyMerchant(description: string): string {
  const text = description
    .replace(/\s+/g, " ")
    .replace(/\s*\*.*$/, "")
    .replace(/\s+(SINGAPORE\s+)?(SGP|SG|SINGAPORE)$/i, "")
    .replace(/[\s,.-]+$/, "")
    .trim();
  const name = text || description.trim();
  // Shouting only: a name typed in mixed case was meant that way.
  return name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s/&(-])([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase())
    : name;
}
