import { config } from "dotenv";
config({ path: ".env.local" });
import type { Config } from "drizzle-kit";

// Only for `npm run db:studio`. The schema is created and changed by the SQL
// files in db/migrations (`npm run db:migrate`), never by drizzle-kit.
export default {
  schema: ["./src/lib/db/schema.ts", "./src/modules/*/db/schema.ts"],
  dialect: "postgresql",
  schemaFilter: ["app"],
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
} satisfies Config;
