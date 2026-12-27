import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Tests that need a real Postgres: `TEST_DATABASE_URL=… npm run test:db`.
// The migrations must already be applied. Each test makes its own users.
// Checked only when tests run: other tools read this file too.
const url = process.env.TEST_DATABASE_URL ?? "";
if (!url && process.env.VITEST) throw new Error("TEST_DATABASE_URL is not set");
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
  throw new Error("Database tests only run against a database on this machine.");
}

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next's own marker package, which only exists inside its bundler.
      "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.dbtest.ts"],
    env: { DATABASE_URL: url, APP_ENCRYPTION_KEY: "test-only-key-test-only-key-test-only" },
  },
});
