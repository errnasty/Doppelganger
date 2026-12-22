/**
 * First categories for places nobody has filed yet, by the names categories
 * start with. Only for what is certain: one the owner filed before, or a rule,
 * always wins, and a category they renamed or removed is left alone.
 */
const KNOWN: [category: string, places: RegExp][] = [
  ["Transport", /^(bus\/mrt|simplygo|ez-?link|grab\b(?! ?(food|mart|pay))|gojek|tada\b|ryde\b|zig\b|comfort ?(delgro|taxi)|anywheel|helloride|bluesg|shell\b|esso\b|caltex)/i],
  ["Groceries", /^(ntuc|fairprice|fp xtra|cold storage|sheng siong|giant\b|redmart|prime supermarket|little farms|grab ?mart)/i],
  ["Food & drink", /^(mcdonald|kfc\b|burger king|subway\b|starbucks|toast box|ya kun|koufu|kopitiam|foodpanda|deliveroo|grab ?food|old chang kee|jollibee|pizza hut|domino'?s|guzman y gomez|4fingers|chagee|koi the|liho\b|gong cha|mr coconut|luckin|the coffee bean|stuff'?d|crystal jade|din tai fung)/i],
  ["Shopping", /^(shopee|lazada|amazon|uniqlo|don don donki|daiso|ikea|decathlon|muji|h ?& ?m\b|zara\b|qoo10|taobao|popular book|challenger)/i],
  ["Health", /^(guardian|watsons|unity pharmacy|polyclinic|raffles medical|healthway)/i],
  ["Fun", /^(spotify|netflix|disney ?(plus|\+)|steam(games)?\b|playstation|nintendo|golden village|gv\b|shaw theatres|cathay cineplex)/i],
  ["Bills", /^(singtel|starhub|m1\b|simba\b|circles\.?life|gomo\b|giga\b|sp (services|digital|group)|geneco|town council|iras\b)/i],
  ["Travel", /^(singapore airlines|scoot\b|airasia|jetstar|agoda|booking\.com|airbnb|klook|trip\.com|expedia)/i],
];
/** Money moving between a person's own places, whichever way it goes. */
const OWN = /^(interactive br|ibkr\b|tiger brokers|moomoo|syfe|endowus|stashaway|send back from paylah|top-?up to paylah)/i;
const CODES: Record<string, string> = { SAL: "Salary", INT: "Other income" };

/** The name of a likely category, or null when only its owner can say. */
export function guessCategory(place: string, code: string, amount: number): string | null {
  if (OWN.test(place)) return "Transfer";
  if (amount > 0) return CODES[code] ?? null;
  return KNOWN.find(([, places]) => places.test(place))?.[0] ?? null;
}
