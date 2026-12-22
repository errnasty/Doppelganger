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

/**
 * DBS and POSB "Transaction Alerts": either labelled lines (Date & Time,
 * Amount, From, To) or one sentence, "A card txn of SGD4.50 from DBS/POSB card
 * ending 1234 to SHOP on 07 May 04:23 (SGT) was completed."
 */
const dbs: Parser = {
  bank: "DBS/POSB",
  domains: ["dbs.com", "dbs.com.sg", "posb.com.sg"],
  read(email) {
    const text = email.text;
    const sentence = text.match(
      /txn of\s+([A-Z]{3})\s?([\d,]+\.\d{2})\s+from\s+(.+?)\s+to\s+(.+?)\s+on\s+(\d{1,2} [A-Za-z]{3})/i,
    );
    const amount = sentence ?? field(text, "Amount")?.match(AMOUNT) ?? text.match(AMOUNT);
    if (!amount) return { kind: "other" };

    const from = sentence?.[3] ?? field(text, "From");
    const to = sentence?.[4] ?? field(text, "To");
    const received = /\byou(?:'ve| have)? received\b/i.test(text) || (!!to && ENDING.test(to) && !(from && ENDING.test(from)));
    const [mine, other] = received ? [to, from] : [from, to];
    const day = dayFrom(sentence?.[5] ?? field(text, "Date & Time") ?? "", email.sent);
    const value = Number(amount[2].replace(/,/g, ""));
    const alert: ParsedAlert = {
      bank: dbs.bank,
      day: day ?? email.sent,
      amount: received ? value : -value,
      currency: amount[1].toUpperCase(),
      last4: mine?.match(ENDING)?.[1] ?? null,
      description: other?.trim().slice(0, 200) || email.subject || "Bank alert",
    };
    // A card that was declined or refunded reads much like one that was charged.
    const odd = /declined|unsuccessful|not (?:been )?(?:approved|completed)|revers|refund|cancel/i.test(text);
    const sure = !odd && !!mine && !!other && !!day && value > 0;
    return { kind: sure ? "alert" : "unsure", alert };
  },
};

/** Every bank whose alerts can be read. Add one here, with a fixture test. */
export const PARSERS: Parser[] = [dbs];

export function readAlert(email: InboundEmail): Reading {
  const domain = email.from.split("@")[1] ?? "";
  const parser = PARSERS.find((p) => p.domains.some((d) => domain === d || domain.endsWith(`.${d}`)));
  return parser ? parser.read(email) : { kind: "unsure", alert: null };
}

/** The value after "Label:", up to the line's end or the next known label. */
function field(text: string, label: string): string | undefined {
  const end = "\\n|\\s+(?:Date & Time|Amount|From|To)\\s*:|\\s+(?:If (?:this|you|unauthori)|Thank you|To view|Please)|$";
  const name = label.replace("&", "(?:&|and)");
  const value = text.match(new RegExp(`(?:^|\\s)${name}\\s*:\\s*(.+?)(?=${end})`, "i"))?.[1];
  return value?.trim() || undefined;
}

/** "10 MAY 19:21 (SGT)" has no year: it is the latest such day by `sent`. */
function dayFrom(text: string, sent: string): string | null {
  const m = text.match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*(?:\s+(\d{4}))?\b/);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const on = (year: number) => `${year}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const year = Number(m[3] ?? sent.slice(0, 4));
  // Singapore's morning is still the day before in UTC, hence the extra day.
  const day = !m[3] && on(year) > addDays(sent, 1) ? on(year - 1) : on(year);
  return Number.isNaN(Date.parse(`${day}T00:00:00Z`)) ? null : day;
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
