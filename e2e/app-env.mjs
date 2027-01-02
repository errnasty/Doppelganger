import { join } from "node:path";
import { generateVAPIDKeys } from "web-push";
import { CROWD } from "./crowd/people.mjs";
import { INBOUND_EMAIL_SECRET, LOOK_USER, MOCK_PORT, MONEY_USER, NEWCOMERS, SERVICE_KEY, TABS_USER, READER, UPLOAD_USER, USER } from "./fixtures.mjs";

/** What the app needs, from the repository's folder, to run against the mock backend, for the browser tests and for crowd/load.mjs. */
export function appEnv(database) {
  // Made fresh each time: the tests turn messages on, but never send one.
  const vapid = generateVAPIDKeys();
  return {
    NODE_OPTIONS: `--import ${join(process.cwd(), "e2e/redirect-apis.mjs")}`,
    NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${MOCK_PORT}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e",
    DATABASE_URL: database ?? "postgresql://x:x@localhost:5432/x",
    ALLOWED_EMAILS: [USER, MONEY_USER, UPLOAD_USER, LOOK_USER, TABS_USER, READER, ...NEWCOMERS, ...CROWD].map((u) => u.email).join(","),
    AI_PROVIDER: "anthropic",
    ANTHROPIC_API_KEY: "e2e",
    OPENROUTER_API_KEY: "e2e",
    EMBEDDINGS_PROVIDER: "voyage",
    VOYAGE_API_KEY: "e2e",
    VITALS_API_URL: `http://localhost:${MOCK_PORT}/vitals`,
    VITALS_SERVICE_KEY: SERVICE_KEY,
    MOOMOO_URL: `http://localhost:${MOCK_PORT}/moomoo`,
    YAHOO_URL: `http://localhost:${MOCK_PORT}/yahoo`,
    OPEN_LIBRARY_URL: `http://localhost:${MOCK_PORT}/library`,
    OPEN_LIBRARY_COVERS_URL: `http://localhost:${MOCK_PORT}/library`,
    TIGER_SIGNIN_URL: `http://localhost:${MOCK_PORT}/tiger`,
    TIGER_API_URL: `http://localhost:${MOCK_PORT}/tiger/gateway`,
    APP_ENCRYPTION_KEY: "e2e-only-key-e2e-only-key-e2e-only-key",
    INBOUND_EMAIL_ADDRESS: "hook@example.com",
    INBOUND_EMAIL_SECRET,
    CRON_SECRET: "e2e",
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: "https://example.com",
    // The tests call the jobs they need.
    SCHEDULED_JOBS: "off",
  };
}
