/**
 * First categories for places nobody has filed yet, by the names categories
 * start with. One the owner filed before, or a rule, always wins, and a category
 * they renamed or removed is left alone. What is filed this way is marked, so
 * its owner can check it or take it back.
 */
const KNOWN: [category: string, places: RegExp][] = [
  ["Transport", /^(bus\/mrt|simplygo|ez-?link|grab\b(?! ?(food|mart|pay))|gojek|tada\b|ryde\b|zig\b|comfort ?(delgro|taxi)|anywheel|helloride|bluesg|shell\b|esso\b|caltex)/i],
  ["Groceries", /^(ntuc|fairprice|fp xtra|cold storage|sheng siong|giant\b|redmart|prime supermarket|little farms|grab ?mart|redman\b|phoon huat|scoop wholefoods)/i],
  ["Food & drink", /^(7[ -]?eleven|cheers\b|mcdonald|kfc\b|burger king|subway\b|starbucks|toast box|ya kun|koufu|kopitiam|kpt\b|food ?republic|foodpanda|deliveroo|grab ?food|old chang kee|jollibee|pizza hut|domino'?s|guzman y gomez|4fingers|chagee|koi the|liho\b|gong cha|playmade|each a cup|mr coconut|luckin|the coffee bean|stuff'?d|crystal jade|din tai fung|saizeriya|sukiya|ts\/sukiya|yoshinoya|astons|shake shack|carl'?s jr|wingstop|five guys|popeyes|chateraise|bengawan solo|breadtalk|yochi|llao ?llao|birds of paradise|amacha|coca-?cola)/i],
  ["Shopping", /^(shopee|lazada|amazon|uniqlo|don don donki|daiso|ikea|decathlon|muji|h ?& ?m\b|zara\b|qoo10|taobao|pinduoduo|temu\b|shein\b|popular book|challenger|courts\b|harvey norman)/i],
  ["Health", /^(guardian|watsons|unity pharmacy|polyclinic|raffles medical|healthway)/i],
  ["Fun", /^(spotify|netflix|disney ?(plus|\+)|steam(games)?\b|playstation|nintendo|golden village|gv\b|shaw theatres|cathay cineplex|sistic|ticketmaster)/i],
  ["Bills", /^(singtel|starhub|m1\b|simba\b|circles\.?life|gomo\b|giga\b|sp (services|digital|group)|geneco|town council|iras\b|google\b|microsoft|apple\b|icloud|canva\b|adobe|dropbox|notion\b|github|openai|chatgpt|anthropic|openrouter|voyage ai|railway\b|netlify|vercel|supabase|cloudflare)/i],
  ["Travel", /^(singapore airlines|scoot\b|airasia|jetstar|agoda|booking\.com|airbnb|klook|trip\.com|expedia|grand mercure|ibis\b|hilton|marriott)/i],
];

/** Words that say what a place is, for the ones that aren't a well-known name. */
const WORDS: [category: string, words: RegExp][] = [
  ["Food & drink", /\b(restaurants?|caf[eé]s?|coffee|kopi|teh|tea|juice|drinks?|vendings?|bak(?:ery|ehouse)|bistro|eatery|canteen|tuck ?shop|foodies|hawker|noodles?|ramen|udon|mee|ban mian|laksa|mala|rice|padang|biryani|prata|sushi|bibim(?:bap)?|burgers?|pizza|kebab|grill|bbq|steamboat|hotpot|dim sum|dessert|gelato|ice cream|soya bean|deli|wok|xiang guo|playmade|food)\b/i],
  ["Tithes", /\b(church(?! (?:st|street|rd|road)\b)|cathedral|tithes?|offerings?|faith pledges?|missions? (?:fund|pledges?|giving))\b/i],
  ["Health", /\b(clinic|dental|dentist|medical|hospital|pharmacy|physio(?:therapy)?|optical|tcm)\b/i],
  ["Travel", /\b(hotels?|hostel|resort|airlines?|airways)\b/i],
  ["Home", /\b(aircon|air-?con(?:ditioning)?|plumb(?:er|ing)|electrician|furniture|hardware)\b/i],
  ["Gifts & family", /\b(florists?|flowers?\w*)\b/i],
  ["Fun", /\b(cinemas?|karaoke|ktv|bowling|arcade|museum|marathon|race registration)\b|cineleisure/i],
  ["Groceries", /\b(supermarket|minimart|mini mart|provision)\b/i],
];
/** Money moving between a person's own places, whichever way it goes. */
const OWN = /^(interactive br|ibkr\b|tiger brokers|moomoo|syfe|endowus|stashaway|send back from paylah|top-?up to paylah)/i;
/** Brokers and wallets, which report for themselves or aren't in the app. */
export const isAway = (place: string) => OWN.test(place);
export const isBroker = (place: string) => /^(interactive br|ibkr\b|tiger brokers|moomoo)/i.test(place);
const CODES: Record<string, string> = { SAL: "Salary", INT: "Other income" };

export const FRIENDS = "Split with friends";
/** From here on it may be rent or a loan, which only its owner can say. */
const FRIEND_MOST = 200;
const BUSINESS = /\b(pte|ltd|llp|limited|private|inc|corp|co|company|bank|payments?|holdings?|enterprises?|services?|trading|international|singapore|society|club|school|university|council|board)\b|\d/i;

/** Someone paid by PayNow. DBS hides their name: "JANXX DOX". */
function isHiddenName(place: string, paynow: boolean): boolean {
  const words = place.split(/[^a-z]+/i).filter(Boolean);
  // The last word may have been cut short by the bank.
  const hidden = words.length > 1 && words.slice(0, -1).every((w) => /x$/i.test(w)) && /x$/i.test(words[0]);
  return hidden && (paynow || /xx\b/i.test(place));
}

export type Guessable = { place: string; description: string; amount: number; code?: string };

/** The name of a likely category, or null when only its owner can say. */
export function guessCategory({ place, description, amount, code = "" }: Guessable): string | null {
  if (OWN.test(place)) return "Transfer";
  const paynow = /paynow/i.test(description);
  if (amount > 0) {
    if (CODES[code]) return CODES[code];
    if (/^gov\b/i.test(place)) return "Other income";
    const from = paynow && /\bfrom:\s*(.+?)(?:\s+OTHR\b.*)?$/i.exec(description)?.[1];
    return from && amount < FRIEND_MOST && /\S\s+\S/.test(from) && !BUSINESS.test(from) ? FRIENDS : null;
  }
  const named = [...KNOWN, ...WORDS].find(([, places]) => places.test(place))?.[0];
  if (named) return named;
  return -amount < FRIEND_MOST && isHiddenName(place, paynow) ? FRIENDS : null;
}
