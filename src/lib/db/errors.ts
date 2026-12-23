/** The row is already there: a name taken, or the same thing saved twice. */
export const isDuplicate = (err: unknown): boolean =>
  err instanceof Error && ((err.cause as { code?: unknown } | undefined)?.code ?? (err as { code?: unknown }).code) === "23505";
