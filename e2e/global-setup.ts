import { execFileSync } from "node:child_process";
import { seed } from "./seed.mjs";

/** Brings the test database up to date and resets the e2e user. */
export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) return;
  execFileSync("node", ["scripts/db/migrate.mjs"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
  await seed(url);
}
