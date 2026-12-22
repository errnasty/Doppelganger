import type { Instrumentation } from "next";

// `=== "nodejs"` around each import keeps the database out of the middleware's bundle.

/** Says in the first lines of the log which features this server can't offer, and why. Then starts the scheduled jobs. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { missingSettings } = await import("@/lib/setup-check");
    for (const line of missingSettings(process.env)) console.warn(`[setup] ${line}`);
    const { CRON_SECRET, PORT = "3000", SCHEDULED_JOBS } = process.env;
    if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" && CRON_SECRET && SCHEDULED_JOBS !== "off") {
      const { startJobs } = await import("@/lib/jobs/run");
      startJobs(`http://127.0.0.1:${PORT}`, CRON_SECRET.trim());
    }
  }
}

/** Pages, actions and routes that threw. `digest` is the code the browser is given. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { report } = await import("@/lib/problems/report");
    const digest = (err as { digest?: unknown }).digest;
    report(`${context.routeType} ${context.routePath}`.slice(0, 80), err, {
      code: typeof digest === "string" && /^\w{1,40}$/.test(digest) ? digest : undefined,
      screen: request.path,
    });
  }
};
