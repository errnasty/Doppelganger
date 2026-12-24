/** The list's own address, filters and all, with nothing open beside it. */
export function withoutOpen(base: string, query: Record<string, string | string[] | undefined>): string {
  const q = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (name !== "open" && typeof value === "string") q.set(name, value);
  return q.size ? `${base}?${q}` : base;
}
