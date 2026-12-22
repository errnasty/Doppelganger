import { drizzle as pgDrizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Schema = typeof schema;

function build(): PostgresJsDatabase<Schema> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  // prepare: false is required by Supabase's transaction-mode pooler (6543).
  //
  // max: 10 because this is ONE long-lived server process, not a fleet of
  // serverless instances that each opened their own pool — the old max of 3 was
  // sized for a world where multiplying it by the number of warm functions was
  // how you exhausted Supabase's connection limit. Here the opposite bites:
  // pages that fan out (the Study hub fires ten queries through one
  // Promise.allSettled) were queueing four deep against a pool of three.
  //
  // search_path: the app's tables live in the `app` schema of the shared Railway
  // Postgres (Vitals owns `vitals` beside it). The Drizzle schema names tables
  // unqualified, so the connection resolves them in `app` first; `public` stays
  // on the path because that is where the vector extension's halfvec type and
  // operators are installed. Override with DATABASE_SEARCH_PATH (e.g. "public"
  // to point an old build at the pre-move Supabase database).
  const client = postgres(connectionString, {
    prepare: false,
    max: 10,
    idle_timeout: 20,
    connection: { search_path: process.env.DATABASE_SEARCH_PATH || "app,public" },
  });
  return pgDrizzle(client, { schema });
}

// Built on FIRST USE, not on import. `next build`'s "Collecting page data" step
// imports every route module in the build container, where runtime secrets may
// legitimately be absent — an eager build() turned a missing DATABASE_URL into
// a hard build failure attributed to whichever route happened to be collected
// first. Nothing here connects until a query actually runs, so a build no
// longer depends on production database credentials.
let instance: PostgresJsDatabase<Schema> | null = null;

function getDb(): PostgresJsDatabase<Schema> {
  return (instance ??= build());
}

/**
 * Drizzle client. A Proxy so every call site keeps using `db.select()` etc.
 * unchanged while construction stays deferred. Methods are bound to the real
 * instance because Drizzle's builders rely on internal `this` state.
 */
export const db = new Proxy({} as PostgresJsDatabase<Schema>, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? value.bind(real) : value;
  },
  has(_target, prop) {
    return prop in (getDb() as unknown as object);
  },
  set(_target, prop, value) {
    (getDb() as unknown as Record<PropertyKey, unknown>)[prop] = value;
    return true;
  },
});

export { schema };
