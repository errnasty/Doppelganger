import { customType, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const KINDS = ["bug", "idea"] as const;
export type Kind = (typeof KINDS)[number];
export const STATES = ["new", "planned", "done", "declined"] as const;
export type State = (typeof STATES)[number];

/** Something that went wrong shortly before, as Settings > Problems had it. */
export type Trouble = { code: string; place: string; message: string; detail: string | null; at: string };

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Mirrors db/migrations/0031_feedback.sql.
export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  kind: text("kind").$type<Kind>().notNull(),
  said: text("said").notNull(),
  screen: text("screen"),
  device: text("device"),
  version: text("version").notNull(),
  problems: jsonb("problems").$type<Trouble[]>().default([]).notNull(),
  picture: bytea("picture"),
  state: text("state").$type<State>().default("new").notNull(),
  reply: text("reply"),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
});

export const feedbackKeys = pgTable("feedback_keys", {
  userId: uuid("user_id").primaryKey(),
  keyHash: text("key_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastAt: timestamp("last_at", { withTimezone: true }),
});
