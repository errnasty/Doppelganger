import { boolean, date, pgTable, primaryKey, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors db/migrations/0005_home.sql, 0008 and 0025, which hold the constraints.

export const homeSettings = pgTable("home_settings", {
  userId: uuid("user_id").primaryKey(),
  setUpAt: timestamp("set_up_at", { withTimezone: true }),
  setupListHidden: boolean("setup_list_hidden").default(false).notNull(),
  reminderMinutes: smallint("reminder_minutes"),
  showAmounts: boolean("show_amounts").default(false).notNull(),
  lastRemindedOn: date("last_reminded_on", { mode: "string" }),
  morningMinutes: smallint("morning_minutes"),
  trainingResult: boolean("training_result").default(false).notNull(),
  weekMessage: boolean("week_message").default(false).notNull(),
  watchAskedAt: timestamp("watch_asked_at", { withTimezone: true }),
  birthYear: smallint("birth_year"),
  sex: text("sex", { enum: ["male", "female"] }),
  /** The highest of RANKS that has been shown, so that reaching one is marked once. */
  rankSeen: smallint("rank_seen"),
});

export const masterySkills = pgTable("mastery_skills", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const skillSources = pgTable("skill_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  skillId: uuid("skill_id").notNull(),
  activity: text("activity"),
  tagId: uuid("tag_id"),
});

export const skillCheckins = pgTable(
  "skill_checkins",
  {
    userId: uuid("user_id").notNull(),
    skillId: uuid("skill_id").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    detectedMinutes: smallint("detected_minutes").default(0).notNull(),
    minutes: smallint("minutes").default(0).notNull(),
    corrected: boolean("corrected").default(false).notNull(),
    confirmed: boolean("confirmed").default(false).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.skillId, t.day] }) }),
);

export const statSnapshots = pgTable(
  "stat_snapshots",
  {
    userId: uuid("user_id").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    strength: smallint("strength"),
    stamina: smallint("stamina"),
    knowledge: smallint("knowledge"),
    /** 2 since the middle adult has 50. Numbers from before that aren't compared with these. */
    scale: smallint("scale").default(1).notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.userId, t.day] }) }),
);

export const levelEvents = pgTable("level_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  skillId: uuid("skill_id").notNull(),
  level: smallint("level").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  seen: boolean("seen").default(false).notNull(),
});

export const pushMessages = pgTable(
  "push_messages",
  {
    userId: uuid("user_id").notNull(),
    kind: text("kind").$type<"morning" | "activity" | "week" | "check-in">().notNull(),
    key: text("key").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    sent: boolean("sent").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.userId, t.kind, t.key] }) }),
);

export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  userId: uuid("user_id").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
});
