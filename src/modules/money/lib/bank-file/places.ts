import { isDay } from "@/lib/days";
import { tidyMerchant } from "@/modules/money/lib/rules";

/** What a bank's file says about one entry, before it is made readable. */
export type RawEntry = { code: string; description: string; refs: [string, string, string] };

const CARD = /\b\d{4}([ -]?)\d{4}\1\d{4}\1(\d{4})\b/;

/** A card number is never kept, only how it ends. */
export const hideCards = (text: string) => text.replace(new RegExp(CARD, "g"), "card $2");

/** The last 4 digits of the card it was paid with, or null. */
export const cardIn = (e: RawEntry) => CARD.exec(e.refs[1])?.[2] ?? null;

const MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
const PAID_ON = /\s+(\d{2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$/;

/** Card entries end in the day they were paid, "18DEC", up to weeks before the bank's date. */
export function purchaseDay(e: RawEntry, posted: string): string | null {
  const [, d, m] = (cardIn(e) && PAID_ON.exec(e.refs[0].trim())) || [];
  if (!d) return null;
  const rest = `-${String(MONTHS.indexOf(m) + 1).padStart(2, "0")}-${d}`;
  const year = Number(posted.slice(0, 4));
  const day = `${year}${rest}` <= posted ? `${year}${rest}` : `${year - 1}${rest}`;
  return isDay(day) ? day : null;
}

/**
 * Who a card was used at. The name has 22 places, then a short city and a
 * country; or it runs on into them, "SHOP SINGAPORE SGP", and is cut at 25.
 */
function cardPlace(text: string): string {
  const line = text.trimEnd().replace(PAID_ON, "").trimEnd();
  if (/^.{22} \S{1,3} [A-Z]{2,3}$/.test(line)) return line.slice(0, 22);
  const named = line.replace(/\s+[A-Z]{3}$/, "");
  const cut = named === line && line.length >= 24;
  return named.replace(cut ? /\s+si?n?g?a?p?o?r?e?$/i : /\s+singapore$/i, "");
}

/** The name behind an entry, as the person would say it. */
export function placeIn(e: RawEntry): string {
  const [a, b] = e.refs.map((r) => r.trim());
  const other = /^(?:to|from):\s*(\S.*)$/i.exec(b)?.[1];
  let name = other ?? (cardIn(e) ? cardPlace(e.refs[0]) : a.replace(/^\d+,\s*/, "") || e.description);
  name = name.replace(/\s+/g, " ").trim();
  // Order numbers and terminal IDs, which would make every visit a new place.
  for (let before = ""; before !== name; ) {
    before = name;
    name = name
      .replace(/\s+(\d{4,}|(?=\S*\d)(?=\S*[A-Z])[A-Z0-9]{8,})$/, "")
      .replace(/\s+(pte\.?(\s+l(td?)?\.?)?|ltd\.?)$/i, "")
      .replace(/[\s:]+$/, "");
  }
  name = name.replace(/^www\./i, "").replace(/\.(com|net|org|global|sg)(\.sg)?$/i, "");
  if (name === name.toLowerCase()) name = name.charAt(0).toUpperCase() + name.slice(1);
  if (!name) return e.code === "INT" ? "Interest" : "Bank entry";
  return tidyMerchant(name).slice(0, 80);
}

/**
 * The line OCBC writes under a payment: "18/12/26 xx-1234 CORNER SHOP", or "via
 * PayNow-Mobile to JANE". The day and card in front would make every visit a new
 * place, so they're read and taken off. `text` keeps the bank's own words.
 */
export function underneath(line: string) {
  const [, d, m, y, card, rest] = /^(?:(\d{2})\/(\d{2})\/(?:20)?(\d{2})\s+)?(?:x{2,}-?(\d{4})\s+)?(.*)$/i.exec(line) ?? [];
  const day = d ? `20${y}-${m}-${d}` : "";
  const other = /^(?:(?:othr\b|via\b)[^/]*?\s)?(?:to|from):?\s+(\S.*)$/i.exec(rest)?.[1];
  return { text: line, name: other ?? cardPlace(rest), card: card ?? null, day: isDay(day) ? day : null };
}

/** The bank's words, without card numbers or the numbers that differ every time. */
export function describe(e: RawEntry): string {
  const text = cardIn(e) ? e.refs[0].trimEnd().replace(PAID_ON, "") : hideCards(e.description);
  return text.replace(/\s+/g, " ").trim().slice(0, 300) || placeIn(e);
}
