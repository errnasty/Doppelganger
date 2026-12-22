// Body's one table here (db/migrations/0015_health_keys.sql); the rest of its
// data is Vitals'. No other module imports this.
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const healthKeys = pgTable("health_keys", {
  userId: uuid("user_id").primaryKey(),
  keyHash: text("key_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastAt: timestamp("last_at", { withTimezone: true }),
  lastProblem: text("last_problem"),
});
