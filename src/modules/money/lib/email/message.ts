import { htmlToText } from "@/modules/money/lib/email/text";

/** How long a started test takes the next email that isn't the bank's as its own. */
export const TEST_MINUTES = 30;

export type InboundEmail = {
  to: string[];
  from: string;
  subject: string;
  messageId: string;
  /** The day it was sent, "YYYY-MM-DD" in UTC. */
  sent: string;
  text: string;
};

type Json = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const addresses = (v: unknown): string[] =>
  (Array.isArray(v) ? v.map(str).join(",") : str(v)).toLowerCase().match(/[^\s<>,;"]+@[^\s<>,;"]+/g) ?? [];

/**
 * One shape from the JSON the common email-to-webhook services post:
 * CloudMailin (`envelope`, `headers`, `plain`), Postmark (`From`, `TextBody`)
 * or a plain `{to, from, subject, messageId, date, text, html}`.
 * Null when it isn't an email at all.
 */
export function readInbound(payload: unknown, now = new Date()): InboundEmail | null {
  const p = obj(payload);
  const envelope = obj(p.envelope);
  const headers: Json = Array.isArray(p.Headers)
    ? Object.fromEntries(p.Headers.map(obj).map((h) => [headerKey(str(h.Name)), h.Value]))
    : Object.fromEntries(Object.entries(obj(p.headers)).map(([k, v]) => [headerKey(k), v]));

  const to = [
    ...addresses(envelope.to),
    ...addresses(envelope.recipients),
    ...addresses(p.OriginalRecipient),
    ...addresses(p.To ?? p.to),
  ];
  // The header's sender: a forwarder replaces the envelope's.
  const from = addresses(headers.from ?? p.From ?? p.from)[0] ?? "";
  const messageId =
    str(headers.message_id) || str(p.messageId) || str(p.MessageID) || str(p.message_id);
  if (!to.length || !from || !messageId) return null;

  const plain = str(p.plain) || str(p.TextBody) || str(p.text);
  const html = str(p.html) || str(p.HtmlBody);
  const date = new Date(str(headers.date) || str(p.Date) || str(p.date));
  return {
    to: [...new Set(to)],
    from,
    subject: (str(headers.subject) || str(p.Subject) || str(p.subject)).slice(0, 300),
    messageId: messageId.trim().replace(/^<|>$/g, "").slice(0, 500),
    sent: (Number.isNaN(date.getTime()) ? now : date).toISOString().slice(0, 10),
    text: (plain.trim() ? plain : htmlToText(html)).slice(0, 20_000),
  };
}

const headerKey = (name: string) => name.toLowerCase().replace(/-/g, "_");

/** The person's part of their forwarding address: hook+TOKEN@… or TOKEN@… */
export function addressTokens(to: string[]): string[] {
  return to.map((a) => a.split("@")[0]).map((local) => local.split("+").pop()!);
}
