import {
  BookOpen,
  Brain,
  Check,
  Compass,
  Dumbbell,
  FileText,
  GraduationCap,
  HeartPulse,
  House,
  Library,
  ListChecks,
  MessageCircle,
  Rss,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Tag,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * The feature reference shown on /guide (and the source of truth for the
 * app's teaching copy). Plain data — no JSX — so it can be imported anywhere.
 * Keep entries short and plain-language.
 */
export type GuideSection = {
  id: string;
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  what: string; // one line: what it is
  why: string; // one line: why it helps
  how: string; // one line: how to use it
  href?: string; // deep link into the feature (for logged-in readers)
};

/** The five tabs: shown up top as the mental model. */
export const CORE_LOOP: { step: string; label: string; blurb: string; icon: LucideIcon }[] = [
  { step: "1", label: "Home", icon: House, blurb: "Your double: three stats, your skills, and the evening check-in." },
  { step: "2", label: "Body", icon: Dumbbell, blurb: "Readiness, strength and stamina from your Garmin or uploaded files, and the gym log." },
  { step: "3", label: "Mind", icon: Brain, blurb: "What you read, write and want to remember." },
  { step: "4", label: "Money", icon: Wallet, blurb: "Net worth, spending and investments." },
  { step: "5", label: "Ask", icon: MessageCircle, blurb: "Questions about any of it, answered from your own figures and library." },
];

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "home",
    icon: House,
    eyebrow: "Every day",
    title: "Home: your double",
    what: "Strength, Stamina and Knowledge from 0 to 100, and a level for each skill you're working on.",
    why: "See at a glance whether the effort you put in is adding up.",
    how: "Add a skill and link it to an activity in Body or a tag in Mind, and its hours count by themselves. Level 1 takes one hour, level 10 a hundred, level 100 ten thousand.",
    href: "/home",
  },
  {
    id: "check-in",
    icon: Check,
    eyebrow: "Evening",
    title: "The check-in",
    what: "Today's hours for every skill, already filled in.",
    why: "Ten seconds a day keeps the record honest.",
    how: "Tap Confirm. If something is off, tap the skill and correct it; your number stays. You can go back seven days, and a reminder can be set in Settings. Your day, on Home, shows everything else that day held.",
    href: "/home/check-in",
  },
  {
    id: "body",
    icon: HeartPulse,
    eyebrow: "Train",
    title: "Body",
    what: "How recovered you are today, how strong and how fit, and your trends.",
    why: "Know when to push and when to rest.",
    how: "Connect Garmin once, or upload your Strava export or files from another app. With a watch, Log a workout fills in the session, so you only fix the weights.",
    href: "/body",
  },
  {
    id: "money",
    icon: Wallet,
    eyebrow: "Spend and save",
    title: "Money",
    what: "Net worth, budgets that start from what you usually spend, transactions and investments from IBKR, Tiger or moomoo.",
    why: "Know where it went without keeping a spreadsheet. An AI only ever gets monthly totals and percentages, and only when you ask about money.",
    how: "Add your accounts, then forward your bank's alert emails. Give what lands in Review a category once a week. On a phone, slide a payment to the left to pick its category or split it.",
    href: "/money",
  },
  {
    id: "today",
    icon: Sparkles,
    eyebrow: "Mind · Start of day",
    title: "Today — your Daily Brief",
    what: "An AI-triaged dashboard of your unread articles.",
    why: "Skip the firehose: see what's worth reading now, themes to skim, and what to skip.",
    how: "Open Today. Tap an item to read it, or bookmark it into your library.",
    href: "/today",
  },
  {
    id: "feeds",
    icon: Rss,
    eyebrow: "Read",
    title: "Feeds — your RSS reader",
    what: "Subscribe to sites and blogs; read them distraction-free.",
    why: "One calm place for everything you follow, organized into folders.",
    how: "Add a feed, star favourites, save to Read Later, or bookmark the best into your Directory.",
    href: "/feeds",
  },
  {
    id: "directory",
    icon: Library,
    eyebrow: "Organize",
    title: "Directory — your permanent library",
    what: "Every saved article, note, and document, in folders and tags.",
    why: "Your durable knowledge base — a reading board with limits keeps you focused.",
    how: "Drag items between folders, tag them, and choose Distill to pin an AI summary, or make flashcards.",
    href: "/directory",
  },
  {
    id: "documents",
    icon: FileText,
    eyebrow: "Import",
    title: "Documents — bring your own files",
    what: "Upload PDFs and documents to read and search alongside everything else.",
    why: "Your files become first-class, searchable, ask-able knowledge.",
    how: "Upload in the Directory; open a document to read, highlight, and dig in.",
    href: "/documents",
  },
  {
    id: "study",
    icon: GraduationCap,
    eyebrow: "Grow",
    title: "Study — make it stick",
    what: "One place for flashcards, quizzes, tasks and your study calendar.",
    why: "See what's due and how well each subject is sticking.",
    how: "Open Study to see your stats and what's due today.",
    href: "/study",
  },
  {
    id: "review",
    icon: Brain,
    eyebrow: "Remember",
    title: "Review — spaced repetition",
    what: "Flashcards resurfaced exactly when you're about to forget them.",
    why: "The most efficient way to move facts into long-term memory.",
    how: "Make cards from any item's key points, then review what's due each day.",
    href: "/review",
  },
  {
    id: "ask",
    icon: MessageCircle,
    eyebrow: "Any time",
    title: "Ask: questions about you",
    what: "Answers from your training, sleep, skills, study, money totals, notes and articles.",
    why: "One place to ask what is going well, what slipped, and what you read about it.",
    how: "Ask in your own words. Under each answer you see which of your data it looked at, and numbers open the lines it used. You can also ask it to do things: set a race date, log a gym session or a payment, change a budget, tick off a task or make the text bigger. It shows a card with the exact change, and nothing happens until you tap it.",
    href: "/ask",
  },
  {
    id: "tags",
    icon: Tag,
    eyebrow: "Filter",
    title: "Tags",
    what: "Cross-cutting labels that group items across folders.",
    why: "Slice your library by theme, not just where you filed it.",
    how: "Tag items anywhere; browse and filter by tag from Tags or the sidebar.",
    href: "/tags",
  },
  {
    id: "tasks",
    icon: ListChecks,
    eyebrow: "Do",
    title: "Tasks",
    what: "Checkboxes written in your notes, gathered into one list.",
    why: "Action items never get lost inside a long note.",
    how: "Write `- [ ] something` in any note; check it off from Tasks.",
    href: "/tasks",
  },
  {
    id: "search",
    icon: Search,
    eyebrow: "Find",
    title: "Search & command palette",
    what: "Instant search across everything, plus quick actions.",
    why: "Jump anywhere and do anything without leaving the keyboard.",
    how: "Press ⌘K (Ctrl K) to open it from any screen.",
  },
  {
    id: "settings",
    icon: SettingsIcon,
    eyebrow: "Make it yours",
    title: "Settings",
    what: "Theme, colour palette, fonts, text size, the evening reminder, and study preferences.",
    why: "Tune the reading experience and how AI generates flashcards and quizzes.",
    how: "Pick a look, then change any part of it: colours, text, spacing, menus, Home and shortcuts. Search finds every setting, and Reset puts it back.",
    href: "/settings",
  },
  {
    id: "start",
    icon: Compass,
    eyebrow: "Any time",
    title: "Getting started, again",
    what: "The short list of first steps, and an account full of made-up data to try things in.",
    why: "See what a screen looks like when it is full, or show someone the app without showing them your data.",
    how: "Open Settings, then Help. The sample is kept apart from your own data, and a bar at the top takes you back.",
    href: "/settings?section=help",
  },
];

export type Shortcut = { keys: string[]; label: string };
export const SHORTCUTS: Shortcut[] = [
  { keys: ["⌘K", "Ctrl K"], label: "Open search & command palette" },
  { keys: ["c"], label: "Quick-capture a note" },
  { keys: ["g", "then a letter"], label: "Jump between sections" },
  { keys: ["["], label: "Fold or unfold the sidebar" },
  { keys: ["?"], label: "Show all keyboard shortcuts" },
];

export const GUIDE_ICON = BookOpen;
