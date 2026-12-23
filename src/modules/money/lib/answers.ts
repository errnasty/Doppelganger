import { addDays, dayIn } from "@/lib/days";

// What reading any broker's answers takes: their problems, and their odd ways
// of writing numbers, currencies and days.

/** Something the person can act on, in words for them. */
export class BrokerError extends Error {}
/** The person's answer on the broker's page was no, or more than this app may have. */
export class BrokerDeclined extends BrokerError {}
/** The broker no longer accepts the sign-in. Only signing in again helps. */
export class BrokerSignedOut extends BrokerError {
  constructor(broker: string) {
    super(`${broker} has signed you out. Sign in again to keep your holdings up to date.`);
  }
}
/** The token isn't accepted. Renewing it may help. */
export class TokenRefused extends Error {}

export type Row = Record<string, unknown>;
export const row = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
export const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
/** Offshore and onshore yuan are one currency as far as the exchange rates here go. */
export const currencyOf = (v: unknown) => {
  const c = text(v).toUpperCase();
  return c === "CNH" ? "CNY" : c;
};

const ZONES: Record<string, string> = {
  USD: "America/New_York",
  CAD: "America/Toronto",
  HKD: "Asia/Hong_Kong",
  SGD: "Asia/Singapore",
  MYR: "Asia/Kuala_Lumpur",
  CNY: "Asia/Shanghai",
  JPY: "Asia/Tokyo",
  KRW: "Asia/Seoul",
  AUD: "Australia/Sydney",
};
export const zoneOf = (currency: string) => ZONES[currency] ?? ZONES.USD;

/** The last day this currency's market opened. A price asked for before then is yesterday's. */
export function marketDay(currency: string, now = new Date()): string {
  const zone = zoneOf(currency);
  let day = dayIn(zone, new Date(now.getTime() - 9 * 3_600_000));
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) day = addDays(day, -1);
  return day;
}

/** Keeps what an account did send when a part of it doesn't arrive, and remembers which part. */
export function gather() {
  const missing: string[] = [];
  const faults: unknown[] = [];
  /** `part` is what to call it when it matters that it's gone. */
  const orElse = async <T>(part: string | null, other: T, work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (err) {
      if (err instanceof TokenRefused || err instanceof BrokerSignedOut) throw err;
      faults.push(err);
      if (part) missing.push(part);
      return other;
    }
  };
  return { missing, faults, orElse };
}
