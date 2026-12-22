import { desc, sql } from "drizzle-orm";
import { XMLParser } from "fast-xml-parser";
import { db } from "@/lib/db";
import { fxRates } from "@/modules/money/db/schema";

/** Units of each currency per euro. */
export type Rates = ReadonlyMap<string, number>;

/** `amount` in another currency, or null when either rate is unknown. */
export function convert(amount: number, from: string, to: string, rates: Rates): number | null {
  if (from === to) return amount;
  const [a, b] = [rates.get(from), rates.get(to)];
  return a && b ? (amount / a) * b : null;
}

/** The latest rate known for every currency. */
export async function loadRates(): Promise<Rates> {
  const rows = await db
    .selectDistinctOn([fxRates.currency], { currency: fxRates.currency, perEuro: fxRates.perEuro })
    .from(fxRates)
    .orderBy(fxRates.currency, desc(fxRates.day));
  return new Map([["EUR", 1], ...rows.map((r) => [r.currency, r.perEuro] as const)]);
}

/** Reads the European Central Bank's daily reference file. */
export function parseEcb(xml: string): { day: string; rates: { currency: string; perEuro: number }[] } {
  const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" }).parse(xml);
  const cube = doc?.["gesmes:Envelope"]?.Cube?.Cube;
  const entries: { currency?: string; rate?: string }[] = Array.isArray(cube?.Cube) ? cube.Cube : [];
  const rates = entries
    .map((e) => ({ currency: String(e.currency), perEuro: Number(e.rate) }))
    .filter((r) => /^[A-Z]{3}$/.test(r.currency) && r.perEuro > 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cube?.time ?? "") || !rates.length) {
    throw new Error("the exchange rate file wasn't in the expected format");
  }
  return { day: cube.time, rates };
}

const ECB = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";

export async function refreshRates(): Promise<number> {
  const res = await fetch(ECB, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`exchange rates answered ${res.status}`);
  const { day, rates } = parseEcb(await res.text());
  await db
    .insert(fxRates)
    .values(rates.map((r) => ({ ...r, day })))
    .onConflictDoUpdate({
      target: [fxRates.currency, fxRates.day],
      set: { perEuro: sql`excluded.per_euro` },
    });
  return rates.length;
}
