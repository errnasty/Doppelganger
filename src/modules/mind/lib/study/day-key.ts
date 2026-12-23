/** UTC YYYY-MM-DD key for a date. */
export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}
