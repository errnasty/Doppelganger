import {
  BookOpen,
  Brain,
  Check,
  Compass,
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
  title: string;
  what: string; // one line: what it is
  how: string; // one line: how to use it
  href?: string; // deep link into the feature (for logged-in readers)
};

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "home",
    icon: House,
    title: "Home",
    what: "Strength, Stamina and Knowledge from 0 to 100, and a level for each skill you're working on.",
    how: "Add a skill and link it to an activity in Body or a tag in Mind, and its hours count by themselves. Level 1 takes one hour, level 10 a hundred, level 100 ten thousand.",
    href: "/home",
  },
  {
    id: "check-in",
    icon: Check,
    title: "The check-in",
    what: "Today's hours for every skill, already filled in.",
    how: "Tap Confirm. If something is off, tap the skill and correct it; your number stays. You can go back seven days, and a reminder can be set in Settings. Your day, on Home, shows everything else that day held.",
    href: "/home/check-in",
  },
  {
    id: "body",
    icon: HeartPulse,
    title: "Body",
    what: "How recovered you are today, a training plan around your Garmin runs, how strong and how fit you are, and your trends.",
    how: "Connect Garmin once, or upload your Strava export or files from another app. With a watch, Log a workout fills in the session, so you only fix the weights. Under Plan, say what you want to train, check the sessions, and tap Add to plan and Garmin.",
    href: "/body",
  },
  {
    id: "money",
    icon: Wallet,
    title: "Money",
    what: "Net worth, budgets that start from what you usually spend, transactions and investments from IBKR, Tiger or moomoo.",
    how: "Add your accounts, then forward your bank's alert emails. Give what lands in Review a category once a week. On a phone, slide a payment to the left to pick its category or split it.",
    href: "/money",
  },
  {
    id: "today",
    icon: Sparkles,
    title: "Today",
    what: "An AI-triaged dashboard of your unread articles.",
    how: "Open Today. Tap an item to read it, or bookmark it into your library.",
    href: "/today",
  },
  {
    id: "feeds",
    icon: Rss,
    title: "Feeds",
    what: "Subscribe to sites and blogs; read them distraction-free.",
    how: "Add a feed, star favourites, save to Read Later, or bookmark the best into your Directory.",
    href: "/feeds",
  },
  {
    id: "directory",
    icon: Library,
    title: "Directory",
    what: "Every saved article, note, and document, in folders and tags.",
    how: "Drag items between folders, tag them, and choose Distill to pin an AI summary, or make flashcards.",
    href: "/directory",
  },
  {
    id: "documents",
    icon: FileText,
    title: "Documents",
    what: "Upload PDFs and documents to read and search alongside everything else.",
    how: "Upload in the Directory; open a document to read, highlight, and dig in.",
    href: "/documents",
  },
  {
    id: "study",
    icon: GraduationCap,
    title: "Study",
    what: "One place for flashcards, quizzes, tasks and your study calendar.",
    how: "Open Study to see your stats and what's due today.",
    href: "/study",
  },
  {
    id: "review",
    icon: Brain,
    title: "Review",
    what: "Flashcards resurfaced exactly when you're about to forget them.",
    how: "Make cards from any item's key points, then review what's due each day.",
    href: "/review",
  },
  {
    id: "ask",
    icon: MessageCircle,
    title: "Ask",
    what: "Answers from your training, sleep, skills, study, money totals, notes and articles.",
    how: "Ask in your own words. Under each answer you see which of your data it looked at, and numbers open the lines it used. You can also ask it to do things: set a race date, log a gym session or a payment, change a budget, tick off a task or make the text bigger. It shows a card with the exact change, and nothing happens until you tap it.",
    href: "/ask",
  },
  {
    id: "tags",
    icon: Tag,
    title: "Tags",
    what: "Cross-cutting labels that group items across folders.",
    how: "Tag items anywhere; browse and filter by tag from Tags or the sidebar.",
    href: "/tags",
  },
  {
    id: "tasks",
    icon: ListChecks,
    title: "Tasks",
    what: "Checkboxes written in your notes, gathered into one list.",
    how: "Write `- [ ] something` in any note; check it off from Tasks.",
    href: "/tasks",
  },
  {
    id: "search",
    icon: Search,
    title: "Search",
    what: "Instant search across everything, plus quick actions.",
    how: "Press ⌘K (Ctrl K) to open it from any screen.",
  },
  {
    id: "settings",
    icon: SettingsIcon,
    title: "Settings",
    what: "Theme, colour palette, fonts, text size, the evening reminder, and study preferences.",
    how: "Pick a look, then change any part of it: colours, text, spacing, menus, Home and shortcuts. Search finds every setting, and Reset puts it back.",
    href: "/settings",
  },
  {
    id: "start",
    icon: Compass,
    title: "Sample data",
    what: "The short list of first steps, and an account full of made-up data to try things in.",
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
