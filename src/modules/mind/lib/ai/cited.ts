/** The numbers an answer cites: [1], [2][3], [1, 2] and [1-3]. Not the ones inside code. */
export function citedNumbers(text: string): Set<number> {
  const prose = text.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g, " ");
  const cited = new Set<number>();
  for (const [, inside] of prose.matchAll(/\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g)) {
    for (const part of inside.split(",")) {
      const [from, to = from] = part.split(/[–-]/).map(Number);
      for (let n = from; n <= Math.min(to, from + 20); n++) cited.add(n);
    }
  }
  return cited;
}

/** Only the sources an answer rests on. Being looked at doesn't make something a source. */
export function onlyCited<S extends { n: number }>(text: string, sources: S[]): S[] {
  const cited = citedNumbers(text);
  return sources.filter((s) => cited.has(s.n));
}
