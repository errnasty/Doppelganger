import { addDays } from "@/lib/days";
import type { InboundEmail } from "@/modules/money/lib/email/message";

export type ParsedAlert = {
  bank: string;
  day: string;
  /** Negative is money out. */
  amount: number;
  currency: string;
  /** Ending of the card or account, when the alert names one. */
  last4: string | null;
  description: string;
  /** Sent or received by PayNow, so the other side may be a person. */
  paynow?: boolean;
  /** A move to another account of the same person, whose ending is `other4`. */
  own?: boolean;
  other4?: string | null;
  /** A card payment the bank undid. Only as good as the payment it gives back. */
  back?: boolean;
  /** The alert doesn't say who the other side was. */
  unnamed?: boolean;
};

/**
 * What an email turned out to be. `alert` is certain enough to book; `unsure`
 * goes to its owner, with whatever could be read; `other` is mail with no money
 * in it, such as a sign-in notice.
 */
export type Reading =
  | { kind: "alert"; alert: ParsedAlert }
  | { kind: "unsure"; alert: ParsedAlert | null }
  | { kind: "other" };

type Parser = { bank: string; domains: string[]; read: (email: InboundEmail) => Reading };

const AMOUNT = /\b([A-Z]{3})\s?([\d,]+\.\d{2})\b/;
const ENDING = /ending(?:\s+(?:in|with))?\s*[:.]?\s*(\d{4})\b/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Mail from the bank's alert address that is never about a payment. */
const NOT_PAYMENT = /\b(otp|one-time password|limit|manage card|edocuments?|new device)\b/i;

/** Bold stars and table bars from a mail program's plain text, and "S$" for SGD. */
const plain = (text: string) =>
  text
    .replace(/\*([A-Za-z& ]+:)\s*\*/g, "$1 ")
    .replace(/\|/g, " ")
    .replace(/\bUS\$\s?(?=\d)/g, "USD")
    .replace(/\bS\$\s?(?=\d)/g, "SGD");

/**
 * DBS and POSB alerts. Card payments, PayNow and NETS come as labelled lines
 * (Date & Time, Amount, From, To); money received has the amount and the day in
 * a sentence, "You have received SGD 3.20 via PayNow on 20 Dec 2026", above From
 * and To. An older form is all one sentence: "A card txn of SGD4.50 from DBS/POSB
 * card ending 1234 to SHOP on 07 May 04:23 (SGT) was completed."
 */
const dbs: Parser = {
  bank: "DBS/POSB",
  domains: ["dbs.com", "dbs.com.sg", "posb.com.sg"],
  read(email) {
    if (NOT_PAYMENT.test(email.subject)) return { kind: "other" };
    const text = plain(email.text);
    const sentence = text.match(
      /txn of\s+([A-Z]{3})\s?([\d,]+\.\d{2})\s+from\s+(.+?)\s+to\s+(.+?)\s+on\s+(\d{1,2} [A-Za-z]{3})/i,
    );
    const amount = sentence ?? field(text, "Amount")?.match(AMOUNT) ?? text.match(AMOUNT);
    if (!amount) return { kind: "other" };

    const from = sentence?.[3] ?? field(text, "From");
    const to = sentence?.[4] ?? field(text, "To");
    const received = /\byou(?:'ve| have)? received\b/i.test(text) || (!!to && ENDING.test(to) && !(from && ENDING.test(from)));
    const [mine, other] = received ? [to, from] : [from, to];
    const when = sentence?.[5] ?? field(text, "Date & Time") ?? text.match(/\breceived\b.{0,80}?\bon\s+(\d{1,2} [A-Za-z]{3}(?: \d{4})?)/i)?.[1];
    const day = dayFrom(when ?? "", email.sent);
    const value = Number(amount[2].replace(/,/g, ""));
    // "Your Funds Transfer to own account dated 31 Dec has been completed."
    const own = /\btransfer\s+to\s+(?:your\s+)?own\s+account\b/i.test(text);
    const alert: ParsedAlert = {
      bank: dbs.bank,
      day: day ?? email.sent,
      amount: received ? value : -value,
      currency: amount[1].toUpperCase(),
      last4: mine?.match(ENDING)?.[1] ?? null,
      // "A SHOP (UEN ending 123A)": the part in brackets is no name.
      description: other?.replace(/\s*\([^()]*\bending\b[^()]*\)\s*$/i, "").replace(/\s+A\/C ending.*$/i, "").trim().slice(0, 200) || email.subject || "Bank alert",
      ...(/\bpaynow\b/i.test(text) ? { paynow: true } : {}),
      ...(own ? { own, other4: other?.match(ENDING)?.[1] ?? null } : {}),
    };
    // A card that was declined or refunded reads much like one that was charged.
    const odd = /declined|unsuccessful|not (?:been )?(?:approved|completed)|revers|refund|cancel/i.test(text);
    const sure = !odd && !!mine && !!other && !!day && value > 0;
    return { kind: sure ? "alert" : "unsure", alert };
  },
};

const SUM = String.raw`(?<currency>[A-Z]{3})\s?(?<amount>[\d,]*\.?\d+)`;
const CARD = String.raw`your UOB card ending (?<last4>\d{4}) on`;
/** "on your a/c ending 1234 at 6:57PM SGT, 27 Aug 26" */
const PAID_FROM = String.raw`(?:on|from) your a/c ending (?<last4>\d{4}) at \d{1,2}:\d{2}\s?[AP]M(?: SGT)?,? (?<day>\d{1,2} [A-Z]{3} \d{2,4})\b`;
const OTHER = String.raw`(?<other>.{1,160}?)`;
const uobForm = (form: string, more: Partial<UobForm> = {}): UobForm => ({ form: new RegExp(form, "i"), sign: -1, sure: true, ...more });
type UobForm = { form: RegExp; sign: 1 | -1; sure: boolean; name?: string; also?: Partial<ParsedAlert> };

/** What UOB writes, one sentence for each kind of payment. */
const UOB_FORMS: UobForm[] = [
  uobForm(String.raw`\b(?:A|The 1st) transaction of ${SUM} was made with ${CARD} (?<day>\d{2}/\d{2}/\d{2,4}) at ${OTHER}\.(?=\s*(?:$|If |UOB |Please |Call ))`),
  uobForm(String.raw`\btransaction of (?<amount>[\d,]*\.?\d+)\s?(?<currency>[A-Z]{3}) made with ${CARD} (?<day>\d{1,2} [A-Z]{3} \d{2,4})\b.{0,20}? at ${OTHER} (?:has been|is|was) reversed\b`, {
    sign: 1,
    also: { back: true },
  }),
  uobForm(String.raw`\brefund of ${SUM} from ${OTHER} has been made to ${CARD} (?<day>\d{1,2} [A-Z]{3} \d{2,4})\b`, { sign: 1 }),
  uobForm(String.raw`\bYou made an? PayNow transfer of ${SUM} to ${OTHER} ${PAID_FROM}`, { also: { paynow: true } }),
  uobForm(String.raw`\bYou made an? NETS QR payment of ${SUM} to ${OTHER} ${PAID_FROM}`),
  // One wording for both, so it may not have left the account yet.
  uobForm(String.raw`\bYou made/scheduled an? .{1,40}? of ${SUM} to ${OTHER} ${PAID_FROM}`, { sure: false }),
  uobForm(String.raw`\bATM cash withdrawal of ${SUM} was made on your UOB account ending (?:with )?(?<last4>\d{4}) at \d{1,2}:\d{2}\s?[AP]M,? (?<day>\d{1,2} [A-Z]{3} \d{2,4})\b`, {
    name: "ATM cash withdrawal",
  }),
  uobForm(String.raw`\btransit transactions of ${SUM} has been billed to ${CARD} (?<day>\d{2}/\d{2}/\d{2,4})`, { name: "BUS/MRT" }),
  uobForm(String.raw`\bYou have received ${SUM} in your PayNow-linked account ending (?<last4>\d{4}) on (?<day>\d{1,2}-[A-Z]{3}-\d{4})`, {
    sign: 1,
    name: "PayNow received",
    also: { unnamed: true },
  }),
];

/**
 * UOB alerts: one sentence, then a disclaimer. All come from one address, under
 * subjects that say little ("UOB Personal Internet Banking Notification
 * Alerts"), so only the sentence counts. Anything else with an amount is asked about.
 */
const uob: Parser = {
  bank: "UOB",
  domains: ["uobgroup.com"],
  read(email) {
    if (NOT_PAYMENT.test(email.subject)) return { kind: "other" };
    const text = email.text.replace(/\|/g, " ").replace(/\s+/g, " ").trim();
    for (const { form, sign, sure, name, also } of UOB_FORMS) {
      const said = text.match(form)?.groups;
      if (!said) continue;
      const value = Number(said.amount.replace(/,/g, ""));
      const day = fullDay(said.day);
      const other = name ?? said.other.replace(/\s*\([^()]*\bending\b[^()]*\)\s*$/i, "").replace(/\s+a\/c ending.*$/i, "").trim();
      const alert: ParsedAlert = {
        bank: uob.bank,
        day: day ?? email.sent,
        amount: sign * value,
        currency: said.currency.toUpperCase(),
        last4: said.last4,
        description: other.slice(0, 200),
        ...also,
      };
      return { kind: sure && !!day && value > 0 ? "alert" : "unsure", alert };
    }
    // A FAST transfer's outcome has no amount: only one that failed matters, as the transfer itself came before.
    const failed = /\btransfer\b.{0,200}? (?:is|was|has been) (?:unsuccessful|not successful|rejected)|\btransfer\b.{0,200}? (?:has )?failed\b/i.test(text);
    return AMOUNT.test(text) || failed ? { kind: "unsure", alert: null } : { kind: "other" };
  },
};

/** Every bank whose alerts can be read. Add one here, with a fixture test. */
export const PARSERS: Parser[] = [dbs, uob];

const parserFor = (sender: string) => {
  const domain = sender.split("@")[1] ?? "";
  return PARSERS.find((p) => p.domains.some((d) => domain === d || domain.endsWith(`.${d}`)));
};

/** From a bank whose alerts can be read. */
export const isBank = (sender: string) => parserFor(sender) !== undefined;

/**
 * The email inside one that a person forwarded by hand, as Gmail and phones
 * write it: a few header lines, then the original. Anyone could type that, so
 * it is only good for a test and never booked.
 */
export function insideForward(email: InboundEmail): InboundEmail | null {
  const lines = email.text.split(/\r?\n/);
  const from = lines.findIndex((l) => /^[>\s*]*from\s*:.*@/i.test(l));
  if (from < 0) return null;
  // The bank's message has its own "From:" and "To:", further down.
  const to = lines.findIndex((l, i) => i > from && i < from + 12 && /^[>\s*]*to\s*:/i.test(l));
  const blank = lines.findIndex((l, i) => i > from && !l.trim());
  const end = to >= 0 ? to : blank >= 0 ? blank : from;
  const subject = lines.slice(from, end + 1).find((l) => /^[>\s*]*subject\s*:/i.test(l));
  return {
    ...email,
    from: lines[from].toLowerCase().match(/[^\s<>,;"*:[\]()]+@[^\s<>,;"*[\]()]+/)?.[0] ?? "",
    subject: subject?.replace(/^.*?:[\s*]*/, "") ?? "",
    text: lines.slice(end + 1).join("\n"),
  };
}

export function readAlert(email: InboundEmail): Reading {
  const parser = parserFor(email.from);
  return parser ? parser.read(email) : { kind: "unsure", alert: null };
}

/**
 * The value after "Label:", up to the line's end or the next known label. An
 * alert can leave one empty, and what follows it is then no value.
 */
function field(text: string, label: string): string | undefined {
  const next = "(?:Date & Time|Amount|From|To)\\s*:|If (?:this|you|unauthori)|Thank you|To view|Please";
  const name = label.replace("&", "(?:&|and)");
  const value = text.match(new RegExp(`(?:^|\\s)${name}\\s*:(?!\\s*(?:${next}))\\s*(.+?)(?=\\n|\\s+(?:${next})|$)`, "i"))?.[1];
  return value?.trim() || undefined;
}

/** "10 MAY 19:21 (SGT)", or "10 May19:21", has no year: it is the latest such day by `sent`. */
function dayFrom(text: string, sent: string): string | null {
  const m = text.match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*(?:\s+(\d{4})\b)?/);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const on = (year: number) => `${year}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  // Singapore's morning is still the day before in UTC, on New Year's Day even the year before.
  const latest = addDays(sent, 1);
  const year = Number(m[3] ?? latest.slice(0, 4));
  const day = !m[3] && on(year) > latest ? on(year - 1) : on(year);
  return Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ? null : day;
}

/** A day with its year: "07/11/26" (day first), "29 Oct 26" or "01-JAN-2027". */
function fullDay(text: string): string | null {
  const [d, m, y] = text.split(/[\s/-]/);
  const month = /^\d/.test(m) ? Number(m) : MONTHS.indexOf(m.toLowerCase()) + 1;
  const day = `${y.length === 2 ? `20${y}` : y}-${String(month).padStart(2, "0")}-${d.padStart(2, "0")}`;
  const at = new Date(`${day}T00:00:00Z`);
  // 31 February would quietly become March.
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) ? day : null;
}

/**
 * What Google sends to confirm a new forwarding address: a code, a link, or
 * both. Only Google's own confirmation page counts as a link, because a sender's
 * name can be faked and this one is shown as a button.
 */
export function gmailConfirmation(email: InboundEmail): { code: string | null; link: string | null } | null {
  if (email.from !== "forwarding-noreply@google.com") return null;
  const link = email.text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/vf-[^\s<>"')\]]{1,900}/)?.[0] ?? null;
  // The link holds long numbers of its own.
  const code = `${email.subject}\n${email.text.replace(/https?:\S+/g, " ")}`.match(/\b(\d{8,10})\b/)?.[1] ?? null;
  return code || link ? { code, link } : null;
}
