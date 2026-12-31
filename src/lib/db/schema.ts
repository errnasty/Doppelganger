// Tables every module may use. Each module keeps its own tables in
// src/modules/<tab>/db/schema.ts, which no other module imports.
import type { PreferencesRecord } from "@/lib/preferences/schema";
import type { SampleBody } from "@/lib/sample/body";
import type { StartState } from "@/lib/start/state";
import { date,
  type AnyPgColumn,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigint,
  numeric,
} from "drizzle-orm/pg-core";

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().notNull(),
  email: text("email"),
  displayName: text("display_name"),
  timezone: text("timezone").default("Asia/Singapore").notNull(),
  systemPrompt: text("system_prompt"),
  llmConfig: jsonb("llm_config").$type<{
    provider?: "anthropic" | "openai" | "ollama";
    chatModel?: string;
    embeddingsProvider?: "openai" | "voyage" | "ollama";
    embeddingsModel?: string;
  }>(),
  encryptedApiKeys: text("encrypted_api_keys"),
  isSyncing: boolean("is_syncing").default(false).notNull(),
  syncStartedAt: timestamp("sync_started_at", { withTimezone: true }),
  /** Whose sample account this is. Null for a real one. */
  sampleOf: uuid("sample_of").references((): AnyPgColumn => profiles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Let in from Settings, or waiting to be. See src/lib/people/list.ts. */
export const people = pgTable("people", {
  email: text("email").primaryKey(),
  letInAt: timestamp("let_in_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** The weeks someone opened the app. `tabs` is empty for whoever doesn't want theirs counted. See src/lib/visits. */
export const visits = pgTable(
  "visits",
  {
    userId: uuid("user_id").notNull(),
    week: date("week", { mode: "string" }).notNull(),
    tabs: text("tabs").array().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.userId, t.week] })],
);

/** What OpenRouter charged. See src/lib/ai/spend.ts. */
export const aiSpend = pgTable(
  "ai_spend",
  {
    hour: timestamp("hour", { withTimezone: true }).notNull(),
    use: text("use").$type<"ask" | "brief" | "other">().notNull(),
    questions: integer("questions").notNull().default(0),
    inputTokens: bigint("input_tokens", { mode: "number" }).notNull().default(0),
    outputTokens: bigint("output_tokens", { mode: "number" }).notNull().default(0),
    cost: numeric("cost", { precision: 14, scale: 9, mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.hour, t.use] })],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    bucket: text("bucket").notNull(),
    count: integer("count").default(0).notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.bucket] }),
  }),
);

export type Profile = typeof profiles.$inferSelect;

// ── User settings ───────────────────────────────────────────────────────
// One row per user; `settings` is a merged JSONB blob of UI preferences that
// must persist + sync (board WIP limits, board filters, …).
export type UserSettingsData = {
  // How the person shaped the app: theme, layout, shortcuts (src/lib/preferences/schema.ts),
  // with when it last changed, since the newest of a device's and this one wins.
  // Written only by /api/preferences. Additive jsonb key — no migration needed.
  preferences?: PreferencesRecord;
  // Getting started: whether it shows, what is done and which hints were closed.
  // Written only by src/lib/start/store.ts. Additive jsonb key — no migration needed.
  start?: StartState;
  // Whether the tabs they open count in the owner's totals. Unset means yes.
  // Written only by src/lib/visits/actions.ts. Additive jsonb key, no migration needed.
  countTabs?: boolean;
  // In a sample account only: what was changed in its made-up body data.
  sampleBody?: SampleBody;
  // Preferred AI model id (a CHAT_MODELS id) applied to EVERY AI call in the
  // app — Ask + background generation (decks, quizzes, flashcards, tagging…).
  // Unset/null = the env-configured provider defaults. Additive jsonb key —
  // no migration needed.
  aiModel?: string | null;
  // #10 Directory board WIP limits, keyed by reading-status column id.
  wipLimits?: Record<string, number>;
  // #1 Auto-summarize an article when it's opened in the reader.
  autoSummarizeOnOpen?: boolean;
  // Flashcard/quiz generation preferences (Settings → Flashcards & Quiz).
  // Unset = the DEFAULT_* constants in src/modules/mind/lib/ai/study-options.ts.
  flashcardDifficulty?: "easy" | "medium" | "hard";
  flashcardCount?: number;
  quizDifficulty?: "easy" | "medium" | "hard";
  quizCount?: number;
  // Watermark for the "What's New" panel: the id of the newest changelog entry
  // this user has acknowledged (see src/data/changelog.ts). Entries with a
  // greater id are shown as unseen. Additive jsonb key — no migration needed.
  lastSeenChangelog?: string;
  // Whether this user finished (or dismissed) the intro tour. Server-side so
  // it holds across devices/browsers; the legacy localStorage flag is
  // backfilled on first load. Additive jsonb key — no migration needed.
  onboardingDone?: boolean;
  // Topics the user said they want to learn (onboarding step / Settings).
  // Trending ranks matching stories higher. Shallow-merge caveat: always send the whole
  // array. Additive jsonb key — no migration needed.
  interests?: string[];
  // How much detail the Daily Brief goes into — see BRIEF_LEVEL_CONFIG in
  // src/modules/mind/lib/today/brief-plan.ts. Unset = "standard". Additive jsonb key.
  briefLevel?: "concise" | "standard" | "deep";
  // Desk ids (src/modules/mind/lib/today/topics.ts) the user follows, in priority order:
  // these lead the brief and get a section first. Shallow-merge caveat: always
  // send the whole array. Additive jsonb key — no migration needed.
  briefTopics?: string[];
  // Desks the user defined themselves ("Singapore", "Semiconductors", …), each
  // with the terms that claim an article for it. Ids are namespaced `custom:`
  // so they can sit alongside built-in desk ids in `briefTopics` and in the
  // brief-feedback rows. Validated on read by normalizeCustomDesks() — the
  // settings write path is a generic shallow merge and cannot police shape.
  // Shallow-merge caveat: always send the whole array. Additive jsonb key.
  customDesks?: { id: string; label: string; desk: string; keywords: string[] }[];
  // Standing instructions applied to every section of the brief — voice,
  // emphasis, what to leave out. Replaces the old whole-brief `systemPrompt`
  // override, which lived in localStorage (so it never followed the reader to
  // another device) and bypassed the sectioned brief entirely. Server-side, so
  // it syncs. Additive jsonb key — no migration needed.
  briefInstructions?: string;
  // Stories the reader asked to keep following (src/modules/mind/lib/today/story-follow.ts).
  // Bounded and self-expiring, so this never becomes a second desk list nobody
  // remembers creating. Shallow-merge caveat: always send the whole array.
  followedStories?: { title: string; followedAt: string; lastSeenAt: string }[];
  // Bullets the reader marked as filed under the wrong desk
  // (src/modules/mind/lib/today/desk-suggest.ts). Two jobs: the rejected desk stops claiming
  // that story, and a run of corrections about the same subject becomes the
  // suggestion to create a desk for it. Shallow-merge caveat: whole array.
  briefMisfiles?: { title: string; deskId: string; at: string }[];
};

export const userSettings = pgTable(
  "user_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    settings: jsonb("settings").$type<UserSettingsData>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userUnique: uniqueIndex("user_settings_user_unique").on(t.userId),
  }),
);

export type UserSettings = typeof userSettings.$inferSelect;

/** The last turn taken of each scheduled job, and how it went (src/lib/jobs). */
export const jobRuns = pgTable("job_runs", {
  name: text("name").primaryKey(),
  turn: timestamp("turn", { withTimezone: true }).notNull(),
  done: boolean("done").default(true).notNull(),
  tries: smallint("tries").default(0).notNull(),
  retryAt: timestamp("retry_at", { withTimezone: true }),
  runId: uuid("run_id"),
  runningUntil: timestamp("running_until", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  succeededAt: timestamp("succeeded_at", { withTimezone: true }),
  problem: text("problem"),
});
