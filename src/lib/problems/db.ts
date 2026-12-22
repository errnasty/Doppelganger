import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors db/migrations/0006_problems.sql.
export const problems = pgTable("problems", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  code: text("code").notNull(),
  place: text("place").notNull(),
  message: text("message").notNull(),
  detail: text("detail"),
  screen: text("screen"),
  version: text("version").notNull(),
});
