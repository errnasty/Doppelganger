import { boolean, date, pgTable, primaryKey, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors db/migrations/0005_home.sql and 0008, which hold the constraints.

export const homeSettings = pgTable("home_settings", {
  userId: uuid("user_id").primaryKey(),
  setUpAt: timestamp("set_up_at", { withTimezone: true }),
  setupListHidden: boolean("setup_list_hidden").default(false).notNull(),
  reminderMinutes: smallint("reminder_minutes"),
  showAmounts: boolean("show_amounts").default(false).notNull(),
  lastRemindedOn: date("last_reminded_on", { mode: "string" }),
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

export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  userId: uuid("user_id").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
});
