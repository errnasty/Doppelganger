/** The parts of someone's own data that Ask can look at, besides their library. */
export const AREAS = {
  body: { label: "Body", href: "/body" },
  skills: { label: "Skills", href: "/home" },
  study: { label: "Study", href: "/study" },
  money: { label: "Money totals", href: "/money" },
} as const;
export type Area = keyof typeof AREAS;
export const AREA_IDS = Object.keys(AREAS) as Area[];

/** Lines a model can quote as they are: every number with its unit and its period. */
export type AboutSection = { title: string; lines: string[] };

const has = (words: string) => new RegExp(`\\b(?:${words})\\b`, "i");

const NAMED: Record<Area, RegExp> = {
  body: has(
    "runs?|ran|running|runner|jog\\w*|walk\\w*|hik(?:e|es|ed|ing)|rid(?:e|es|ing)|rode|cycl\\w+|bik(?:e|es|ing)|sw[iau]m\\w*|gym|lift\\w*|squats?|bench|deadlifts?|reps?|workouts?|work(?:ed|ing)? out|exercis\\w+|train(?:ed|ing)?|fit(?:ness|ter)?|strength|strong(?:er|est)?|stamina|endurance|rac(?:e|es|ing)|marathon|pace|kms?|kilomet\\w+|sle(?:ep|eping|pt)|rest(?:ed|ing)?|tired|recover\\w*|readiness|heart|pulse|hrv|vo2\\w*|weigh\\w*|body|health\\w*|steps?|injur\\w+|garmin|strava|activit(?:y|ies)|ippt|(?:push|pull|sit|chin)-?ups?",
  ),
  skills: has("skills?|levels?|level(?:led|ing)? up|practi[sc]\\w+|hours?|check-?ins?|ranks?|master\\w*"),
  study: has("flash-?cards?|cards? (?:due|to review)|quiz\\w*|stud(?:y|ied|ies|ying)|learn\\w*|revis(?:e|ed|ing|ion)|review(?:ed|ing)?|knowledge|tasks?|to-?dos?|reading (?:time|habit)|read(?:ing)? (?:more|less|enough|much)"),
  money: has(
    "money|spen[dt]\\w*|budgets?|savings?|save (?:up|money|more|enough)|saved (?:up|money|more|enough|this|last)|earn\\w*|income|salary|pay(?:ing|ments?)?|paid|afford\\w*|expens\\w+|invest\\w*|portfolio|stocks?|shares|etfs?|dividends?|net worth|wealth|debts?|loans?|bank\\w*|financ\\w+|bills?|cash\\w*|brokers?|ibkr|tiger|moomoo",
  ),
};

const PERSONAL = has("i|i['’]m|i['’]ve|i['’]d|i['’]ll|me|my|mine|myself");
/** Asks for the whole picture rather than one part of it. */
const OVERALL = has(
  "about (?:me|myself)|know me|describe me|how am i|how (?:have i|['’]ve i) been|(?:my|this|last|the) (?:day|week|month|quarter|year)|overall|everything|my (?:life|progress|goals?|habits?|stats?|numbers|double|balance)|what (?:should|can|could) i|should i|am i (?:doing|getting|on track)|improv\\w+",
);
/** About what they keep, not about them: "what do my notes say about investing?" */
const LIBRARY = has(
  "notes?|articles?|documents?|pdfs?|books?|papers?|highlight\\w*|directory|folders?|feeds?|library|saved|wrote|written|summari[sz]e|sources?",
);
export const aboutLibrary = (question: string) => LIBRARY.test(question);
/** Nothing to look up in "thanks!". */
export const smallTalk = (question: string) =>
  /^(?:(?:hi|hello|hey|yo|thanks?|thank you|thx|ty|ok(?:ay)?|cool|great|nice|perfect|got it|good (?:morning|afternoon|evening|night)|bye|(?:so|very) much|a lot|there|again)[\s,.!]*)+$/i.test(question.trim());
/** Asks for something to be done, which the library has no part in unless it's named. */
const DO = /^(?:please |(?:can|could|would) you (?:please )?|i (?:want|need|would like|['’]d like) (?:you )?to )?(?:add(?! up)|create|remember|remind me|log|forget|delete|remove|move|tag|save(?! (?:up|money|more))|put|make (?:me |up )?(?:an? |some )?(?:\w+ )?(?:note|task|reminder|flash-?cards?|folder|study plan)|set|change|update(?! me)|switch|turn|mark|tick|confirm|follow|subscribe|hide|track(?! my)|start tracking|use (?:the )?(?:dark|light)|make (?:the |my |it |this )?(?:app |text |font |screen |writing )*(?:dark\w*|light\w*|bigger|larger|smaller)|(?:raise|increase|lower|reduce|cut|trim) .*budgets?)\b/i;
export const asksToDo = (question: string) => DO.test(question.trim());
/** The kinds of change Ask can offer, each a handful of tools (app/api/ask/changes.ts). */
export type Change = "body" | "skills" | "money" | "study" | "app";
const CHANGES: Record<Change, RegExp> = {
  // "Push and legs tomorrow", "make it easier", "I missed yesterday's session".
  body: new RegExp(`${NAMED.body.source}|\\b(?:push|pull|legs?|chest|sessions?|easier|harder|missed|(?:upper|lower) body)\\b`, "i"),
  skills: new RegExp(`${NAMED.skills.source}|\\b(?:notif\\w+|remind\\w*|messages?|alerts?|track\\w*|confirm\\w*)\\b`, "i"),
  money: new RegExp(`${NAMED.money.source}|[$€£¥]\\s?\\d|\\b(?:sgd|usd|dollars?|bucks|bought|cost)\\b`, "i"),
  study: new RegExp(`${NAMED.study.source}|https?://|\\b(?:notes?|articles?|documents?|pages?|sites?|websites?|blogs?|feeds?|follow|subscribe|done|finished|completed)\\b`, "i"),
  app: /\b(?:dark|light|theme|palette|colou?rs?|fonts?|text|bigger|smaller|contrast|motion|animations?|symbols?|corners|spacing|appearance|settings?|home)\b/i,
};
/**
 * Which changes may be meant, so a question about sleep doesn't carry thirty
 * tools. Everything when they ask for something to be done, whatever its words;
 * otherwise what the conversation is about: "it's on 14 February".
 */
export const changesFor = (question: string, said: string): Change[] =>
  (Object.keys(CHANGES) as Change[]).filter((c) => asksToDo(question) || CHANGES[c].test(said));
/** May want something in the library put elsewhere, tagged or deleted. */
export const mayTidy = (question: string) => LIBRARY.test(question) || /\b(?:mov(?:e|ing)|delet(?:e|ing)|remove|tag\w*|organi[sz]\w+|tidy|sort)\b/i.test(question);
/** Their own money, even in a question that also names the library. */
const OWN_MONEY = has(
  "i (?:spen[dt]|earn\\w*|pay|paid|invest\\w*|own|owe)|(?:did|do|can|could|have) i (?:spen[dt]|earn\\w*|pay|paid|afford|invest\\w*)|my (?:money|spending|budgets?|savings?|income|salary|expenses|investments?|portfolio|net worth|finances|debts?|cash ?flow)",
);
/** "And last month?" only makes sense with the question before it. */
const FOLLOWS_ON = /^(?:and|but|or|so|then|what about|how about|why)\b|\b(?:it|that|those|these|they|them|this|there|same|instead)\b/i;

/** About the world rather than the person, however short it is. */
const GENERAL = /^(?:what (?:causes|makes|is an?|are (?!the\b|my\b)|does)|who|where|explain|define|how (?:do|does|did) (?!that|this|it|i))\b/i;

const everyday: Area[] = ["body", "skills", "study"];

function areasOf(question: string, before: Area[]): Area[] {
  // Word lists only know English. Money stays out unless it was already the subject.
  if (!/[a-z]{2}/i.test(question)) return before.length ? before : everyday;
  const library = LIBRARY.test(question);
  const personal = PERSONAL.test(question);
  const named = AREA_IDS.filter((area) => NAMED[area].test(question)).filter(
    (area) => (area === "money" ? !library || OWN_MONEY.test(question) : !library || personal),
  );
  if (named.length) return FOLLOWS_ON.test(question.trim()) ? AREA_IDS.filter((a) => named.includes(a) || before.includes(a)) : named;
  if (library) return [];
  if (!personal && GENERAL.test(question.trim()) && !FOLLOWS_ON.test(question)) return [];
  if (OVERALL.test(question) && (personal || !before.length)) return personal ? [...AREA_IDS] : before;
  const short = question.trim().split(/\s+/).length <= 8;
  if (before.length && (short || FOLLOWS_ON.test(question.trim()))) return before;
  return personal ? everyday : [];
}

/**
 * Which areas the last of these questions needs, given the ones asked before it.
 *
 * Plain rules rather than a model: they decide what leaves the app, so what they
 * do should be the same every time and can be tested.
 */
export function areasFor(questions: string[]): Area[] {
  const last = questions.at(-1);
  // Its tools look up what it takes. The subject stays for the question after.
  if (last && asksToDo(last)) return [];
  return questions.filter((q) => !asksToDo(q)).reduce<Area[]>((before, q) => areasOf(q, before), []);
}

const plain = (text: string) => text.replace(/[<>]/g, " ");

/** What the model reads. `read` holds null for an area that couldn't be read. */
export function aboutBlock(day: string, read: { area: Area; sections: AboutSection[] | null }[]): string {
  const areas = read.map(({ area, sections }) => {
    const said = sections === null
      ? "This couldn't be read just now. Say so, rather than that there is nothing."
      : sections.map((s) => [`## ${s.title}`, ...s.lines].join("\n")).join("\n\n") || "Nothing recorded yet.";
    return `<area name="${AREAS[area].label}" screen="${AREAS[area].href}">\n${plain(said)}\n</area>`;
  });
  return `ABOUT THE PERSON (today is ${day}):\n${areas.join("\n\n") || "(Not looked at: the question didn't seem to be about their own figures.)"}`;
}
