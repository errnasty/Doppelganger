/** The same problem over and over is one row: the newest, and how often. Expects newest first. */
export function group<T extends { place: string; message: string }>(rows: T[]): (T & { times: number })[] {
  const seen = new Map<string, T & { times: number }>();
  for (const row of rows) {
    const key = `${row.place}|${row.message.replace(/ Reference \w+\./, "")}`;
    const first = seen.get(key);
    if (first) first.times += 1;
    else seen.set(key, { ...row, times: 1 });
  }
  return [...seen.values()];
}
