/** From here on a budget is nearly used up. */
const NEARLY = 0.9;

/** The colour of the line that shows how much of a budget is used. The amounts beside it say the same. */
export function budgetColour(spent: number, limit: number): string {
  if (spent > limit) return "hsl(var(--destructive))";
  return limit > 0 && spent >= limit * NEARLY ? "hsl(var(--star))" : "var(--color-accent)";
}
