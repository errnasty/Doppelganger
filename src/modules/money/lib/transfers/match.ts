import { daysBetween } from "@/lib/days";

/** One payment that could be half of a move between a person's own accounts. */
export type Half = {
  id: string;
  accountId: string;
  /** Money put into a card pays off its bill. */
  card: boolean;
  currency: string;
  day: string;
  amount: number;
  /**
   * What its category says: a move, something else its owner chose, something
   * else the app guessed, or nothing yet.
   */
  said: "transfer" | "other" | "guess" | null;
  /** It went to a broker or a wallet, which isn't one of these accounts. */
  away: boolean;
  /** The other account, when the bank named it or its owner has said before. */
  other: string | null;
};

export type Pair = { out: string; into: string };

/** A bank can take a weekend to pass money on. */
export const DAYS_APART = 3;

const cents = (n: number) => Math.round(n * 100);

/**
 * Which payments are two sides of one move. `sure` ones have more to go on than
 * the amount and the day: the bank named the other account, a side is filed as
 * a move already, or it pays off a card. `maybe` is for their owner to say. What
 * the owner filed as anything else is never touched.
 */
export function pairUp(halves: Half[]): { sure: Pair[]; maybe: Pair[] } {
  const open = halves.filter((h) => h.said !== "other");
  const into = Map.groupBy(open.filter((h) => h.amount > 0), (h) => `${h.currency} ${cents(h.amount)}`);
  const found = open
    .filter((h) => h.amount < 0)
    .flatMap((a) =>
      (into.get(`${a.currency} ${cents(-a.amount)}`) ?? []).flatMap((b) => {
        const off = Math.abs(daysBetween(a.day, b.day));
        const elsewhere = (h: Half, o: Half) => h.other !== null && h.other !== o.accountId;
        if (a.accountId === b.accountId || off > DAYS_APART || elsewhere(a, b) || elsewhere(b, a)) return [];
        const named = a.other !== null || b.other !== null;
        if (!named && (a.away || b.away)) return [];
        const moved = a.said === "transfer" || b.said === "transfer" || (b.card && a.said === null && b.said === null);
        if (!named && !moved && (a.said || b.said)) return [];
        return [{ a, b, off, rank: named ? 0 : moved ? 1 : 2 }];
      }),
    )
    .sort((x, y) => x.rank - y.rank || x.off - y.off || (x.a.day < y.a.day ? -1 : 1));

  const taken = new Set<string>();
  const sure: Pair[] = [];
  const maybe: Pair[] = [];
  for (const { a, b, off, rank } of found) {
    if (taken.has(a.id) || taken.has(b.id)) continue;
    // Just as likely to be with a third account: only its owner knows.
    const torn = rank > 0 && found.some((o) =>
      o.rank === rank && o.off === off && !taken.has(o.a.id) && !taken.has(o.b.id) &&
      ((o.a === a && o.b.accountId !== b.accountId) || (o.b === b && o.a.accountId !== a.accountId)));
    (rank === 2 || torn ? maybe : sure).push({ out: a.id, into: b.id });
    taken.add(a.id).add(b.id);
  }
  return { sure, maybe };
}

/** "123-4-567890 : I-BANK": how a bank's file writes the other account. Its last 4 digits. */
export function endingIn(description: string): string | null {
  const number = /(?<![\d-])\d{3}-\d{1,6}-\d{1,7}(?![\d-])/.exec(description)?.[0].replace(/-/g, "");
  return number && number.length >= 8 ? number.slice(-4) : null;
}

export type Move = {
  /** The day it left, and the day it arrived: null while it hasn't. */
  left: string;
  arrived: string | null;
  amount: number;
};

/**
 * What was between accounts on each of `days`: gone from one, not yet in the
 * other. It still belongs to its owner, so net worth counts it. Less than
 * nothing when it showed up before it left, and would count twice.
 */
export function onTheWay(moves: Move[], days: string[]): number[] {
  return days.map((day) =>
    moves.reduce((sum, { left, arrived, amount }) => {
      const gone = left <= day;
      const here = arrived !== null && arrived <= day;
      return sum + (gone && !here ? amount : here && !gone ? -amount : 0);
    }, 0),
  );
}

export type Sent = { day: string; amount: number };
/** Money a broker says came in, and the first day its reports count it. */
export type Received = Sent & { counted: string | null };

/** How long money sent to a broker can stay unseen before it's taken as not reported. */
const BROKER_DAYS = 7;

/** Money sent to a broker, matched with what the broker says it received. */
export function toBroker(sent: Sent[], received: Received[], today: string): Move[] {
  const free = [...received];
  return [...sent]
    .sort((a, b) => (a.day < b.day ? -1 : 1))
    .flatMap((s): Move[] => {
      const i = free.findIndex((r) => {
        const off = daysBetween(s.day, r.day);
        // Converted between currencies, so near enough is the same.
        return off >= -1 && off <= BROKER_DAYS && Math.abs(r.amount - s.amount) <= s.amount * 0.02;
      });
      if (i >= 0) return [{ left: s.day, arrived: free.splice(i, 1)[0].counted, amount: s.amount }];
      return daysBetween(s.day, today) < BROKER_DAYS ? [{ left: s.day, arrived: null, amount: s.amount }] : [];
    });
}
