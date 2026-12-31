// Body's own tables (db/migrations/0015_health_keys.sql and 0034_training_plan.sql);
// the rest of its data is Vitals'. No other module imports this.
import { date, jsonb, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { Change, Exercise, OutlineWeek } from "@/modules/body/lib/plan/schema";

export const healthKeys = pgTable("health_keys", {
  userId: uuid("user_id").primaryKey(),
  keyHash: text("key_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastAt: timestamp("last_at", { withTimezone: true }),
  lastProblem: text("last_problem"),
});

export const trainingGoals = pgTable("training_goals", {
  userId: uuid("user_id").primaryKey(),
  ipptTarget: smallint("ippt_target"),
  ipptDate: date("ippt_date"),
  ipptAge: smallint("ippt_age"),
  pushUps: smallint("push_ups"),
  sitUps: smallint("sit_ups"),
  runS: smallint("run_s"),
  notes: text("notes").notNull().default(""),
  days: smallint("days").array().notNull().default([0, 1, 2, 3, 4, 5, 6]),
  longestMinutes: smallint("longest_minutes").notNull().default(60),
  equipment: text("equipment").notNull().default(""),
  outline: jsonb("outline").$type<OutlineWeek[]>().notNull().default([]),
  draftedFor: date("drafted_for"),
  checkedOn: date("checked_on"),
  garminSeen: jsonb("garmin_seen").$type<Record<string, string>>().notNull().default({}),
  watchIds: text("watch_ids").array().notNull().default([]),
  savedAt: timestamp("saved_at", { withTimezone: true }),
});

export const trainingSessions = pgTable(
  "training_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    day: date("day").notNull(),
    kind: text("kind").$type<"gym" | "home" | "run">().notNull(),
    title: text("title").notNull(),
    minutes: smallint("minutes").notNull(),
    exercises: jsonb("exercises").$type<Exercise[]>().notNull().default([]),
    watchId: text("watch_id"),
    watchSaid: text("watch_said"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique().on(t.userId, t.day)],
);

export const trainingSuggestions = pgTable("training_suggestions", {
  userId: uuid("user_id").primaryKey(),
  answer: text("answer").notNull(),
  changes: jsonb("changes").$type<Change[]>().notNull(),
  /** What the app held back from it, for the person to read. */
  limits: text("limits").array().default([]).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
