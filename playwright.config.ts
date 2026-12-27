import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { generateVAPIDKeys } from "web-push";
import { INBOUND_EMAIL_SECRET, LOOK_USER, MOCK_PORT, MONEY_USER, NEWCOMERS, TABS_USER, UPLOAD_USER, USER, SERVICE_KEY } from "./e2e/fixtures.mjs";

/**
 * E2E smoke suite (e2e/). Runs against a production build:
 *
 *   npm run build && npm run test:e2e
 *
 * The build and the server both need the env below (`npm run build:e2e` sets
 * it for the build): sign-in points at e2e/mock-backend.mjs, which also answers
 * the app's AI calls, so nothing here needs an account or a key.
 *
 * smoke.spec.ts needs nothing else. signed-in.spec.ts also needs
 * E2E_DATABASE_URL, a local Postgres with pgvector; it is skipped without one.
 *
 * Agent sandboxes pre-install Chromium at /opt/pw-browsers/chromium and may
 * pin a different Playwright version than the registry layout expects, so we
 * point executablePath at it when present. CI/dev machines that ran
 * `npx playwright install chromium` use the normal resolution.
 */
const sandboxChromium = "/opt/pw-browsers/chromium";

// Made fresh each time: the tests turn messages on, but never send one.
const vapid = generateVAPIDKeys();

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3123",
    ...(existsSync(sandboxChromium)
      ? { launchOptions: { executablePath: sandboxChromium } }
      : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  globalSetup: "./e2e/global-setup.ts",
  webServer: [
    {
      command: "node e2e/mock-backend.mjs",
      url: `http://localhost:${MOCK_PORT}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm start -- --port 3123",
      url: "http://localhost:3123/login",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        NODE_OPTIONS: `--import ${join(process.cwd(), "e2e/redirect-apis.mjs")}`,
        NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${MOCK_PORT}`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e",
        DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://x:x@localhost:5432/x",
        ALLOWED_EMAILS: [USER, MONEY_USER, UPLOAD_USER, LOOK_USER, TABS_USER, ...NEWCOMERS].map((u) => u.email).join(","),
        AI_PROVIDER: "anthropic",
        ANTHROPIC_API_KEY: "e2e",
        OPENROUTER_API_KEY: "e2e",
        EMBEDDINGS_PROVIDER: "voyage",
        VOYAGE_API_KEY: "e2e",
        VITALS_API_URL: `http://localhost:${MOCK_PORT}/vitals`,
        VITALS_SERVICE_KEY: SERVICE_KEY,
        MOOMOO_URL: `http://localhost:${MOCK_PORT}/moomoo`,
        YAHOO_URL: `http://localhost:${MOCK_PORT}/yahoo`,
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
      },
    },
  ],
});
