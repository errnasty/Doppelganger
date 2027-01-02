import "server-only";
import { cache } from "react";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { describe } from "@/lib/problems/describe";
import { NOT_IN_SAMPLE } from "@/lib/sample/account";
import { askSample } from "@/lib/sample/vitals";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { forgetVitals, recall, WakingError } from "./memory";

/**
 * The one way this app talks to Vitals, the service that owns body data.
 *
 * `vitals()` sends the signed-in user's own token, so Vitals decides whose data
 * it is and nothing here passes a user ID. `vitalsAsService()` is for when nobody
 * is signed in: scheduled jobs, which read a few answers, and a phone
 * delivering Apple Health, whose own key has already said whose it is.
 *
 * What it answers is remembered for a minute (memory.ts), and longer for the
 * screens that would rather open with the last answer than wait for it to wake.
 */

const invalidFields = z.array(z.object({ loc: z.array(z.union([z.string(), z.number()])), msg: z.string() }));

export type VitalsProblem = "unconfigured" | "unreachable" | "refused" | "rejected";

export class VitalsError extends Error {
  // By name: an answer shared through memory.ts may have been asked for by another copy of this file.
  static [Symbol.hasInstance](err: unknown) {
    return (err as Error | null)?.name === "VitalsError";
  }

  constructor(
    readonly problem: VitalsProblem,
    message: string,
    readonly status?: number,
    /** For the log: what was asked, and what came back. */
    detail?: string,
  ) {
    super(message, detail ? { cause: new Error(detail) } : undefined);
    this.name = "VitalsError";
  }

  /** Something is broken, rather than Vitals saying no for a reason it gave. */
  get isFault(): boolean {
    return this.cause !== undefined;
  }
}

export function vitalsConfigured(): boolean {
  return Boolean(process.env.VITALS_API_URL);
}

/** How long to keep knocking, and how often. Asleep, the server needs 2 to 10 seconds. */
const WAKE_MS = 14_000;
const KNOCK_MS = 700;
const NEVER_CONNECTED = /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT)$/;

/** Whether a request failed before it was sent, which makes it safe to send again. */
function neverSent(err: unknown): boolean {
  for (let e = err, depth = 0; e && depth < 4; depth++) {
    const { code, syscall, errors, cause } = e as { code?: string; syscall?: string; errors?: unknown[]; cause?: unknown };
    if (code && (NEVER_CONNECTED.test(code) || (code === "ETIMEDOUT" && (syscall === "connect" || errors)))) return true;
    e = cause ?? errors?.[0];
  }
  return false;
}

/** `fetch`, repeated while nobody answers the door. */
async function fetchAwake(url: string, init: RequestInit, until: number): Promise<Response> {
  for (;;) {
    try {
      return await fetch(url, init);
    } catch (err) {
      if (!neverSent(err) || Date.now() + KNOCK_MS > until) throw err;
      await new Promise((resolve) => setTimeout(resolve, KNOCK_MS));
    }
  }
}

type Options<S extends z.ZodTypeAny> = {
  schema: S;
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
};

/** Which of this request's answers were old ones, so that the page can ask again. */
const lateness = cache(() => ({ late: false }));

/** Whether this page was drawn without all of Body's latest, because its server was asleep. */
export const vitalsWasLate = () => lateness().late;

/**
 * With `patient: false`, for a screen that shouldn't wait, it makes do after a
 * moment with the last answer, or throws a WakingError when there is none.
 */
export async function vitals<S extends z.ZodTypeAny>(
  path: string,
  { patient = true, ...options }: Options<S> & { patient?: boolean },
): Promise<z.infer<S>> {
  const { user, sampleOf } = await requireUser();
  if (sampleOf) {
    // Made-up readings never reach Vitals, and its real ones never reach a sample.
    const { schema, method = "GET", body } = options;
    const answer = await askSample(user.id, { method, path, body });
    if (!answer) throw new VitalsError("rejected", NOT_IN_SAMPLE, method === "GET" ? 404 : 403);
    return schema.parse(answer.data);
  }
  const supabase = await createSupabaseServerClient();
  // The caller has already verified the user (requireUser). This only reads the
  // token out of the cookie to forward it; Vitals verifies it again.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new VitalsError("refused", "Sign in again to see your body data.", 401);
  // The key says this person has been let in, so Vitals needs no list of its own.
  const key = process.env.VITALS_SERVICE_KEY;
  const ask = () => request(path, { Authorization: `Bearer ${token}`, ...(key && { "X-Service-Key": key }) }, options);
  if ((options.method ?? "GET") !== "GET") {
    // Before and after: something read while this was being saved may be from before it.
    forgetVitals(user.id);
    return ask().finally(() => forgetVitals(user.id));
  }
  try {
    const { data, old } = await recall(user.id, path, ask, { patient });
    if (old) lateness().late = true;
    // Its own copy: the remembered one is handed out again.
    return structuredClone(data);
  } catch (err) {
    if (err instanceof WakingError) lateness().late = true;
    throw err;
  }
}

export async function vitalsAsService<S extends z.ZodTypeAny>(
  userId: string,
  path: "/world" | "/morning" | "/planning" | "/sync/today" | "/garmin/status" | `/activities?${string}` | "/apple-health",
  schema: S,
  /** Sent, rather than read. */
  body?: unknown,
): Promise<z.infer<S>> {
  const key = process.env.VITALS_SERVICE_KEY;
  if (!key) throw new VitalsError("unconfigured", "VITALS_SERVICE_KEY is not set.");
  return request(
    `/internal/users/${encodeURIComponent(userId)}${path}`,
    { "X-Service-Key": key },
    body === undefined ? { schema } : { schema, method: "POST", body, timeoutMs: 60_000 },
  ).finally(() => body !== undefined && forgetVitals(userId));
}

async function request<S extends z.ZodTypeAny>(
  path: string,
  headers: Record<string, string>,
  { schema, method = "GET", body, timeoutMs = 15_000 }: Options<S>,
): Promise<z.infer<S>> {
  const base = process.env.VITALS_API_URL;
  if (!base) throw new VitalsError("unconfigured", "Body data isn't set up on this server yet.");

  const asked = `${method} ${path.split("?")[0]}`;
  let response: Response;
  try {
    response = await fetchAwake(
      `${base.replace(/\/+$/, "")}${path}`,
      {
        method,
        headers: {
          ...headers,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs + WAKE_MS),
      },
      Date.now() + WAKE_MS,
    );
  } catch (err) {
    const slow = err instanceof Error && err.name === "TimeoutError";
    throw new VitalsError(
      "unreachable",
      slow ? "Body's server took too long to answer." : "Body's server can't be reached right now.",
      undefined,
      `${asked}: ${describe(err).detail}`,
    );
  }

  if (!response.ok) {
    const { detail, invalid } = await readDetail(response);
    if (response.status === 401 || response.status === 403) {
      // A login route answers 401 for a wrong Garmin password, with its reason.
      throw new VitalsError("refused", detail ?? "Vitals refused this account.", response.status);
    }
    const broken = response.status >= 500;
    throw new VitalsError(
      broken ? "unreachable" : "rejected",
      detail ?? (broken ? "Body's server ran into a problem." : "Body's server didn't accept that."),
      response.status,
      broken || !detail ? `${asked} answered ${response.status}${invalid ? `: ${invalid}` : ""}` : undefined,
    );
  }
  if (response.status === 204) return schema.parse(null);

  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new VitalsError(
      "unreachable",
      "Body's server answered in a form this app doesn't know.",
      response.status,
      `${asked}: ${issues.join("; ")}`,
    );
  }
  return parsed.data;
}

/** Vitals explains a refusal in `detail`; a validation error sends a list of fields instead. */
async function readDetail(response: Response): Promise<{ detail: string | null; invalid: string | null }> {
  const data: unknown = await response.json().catch(() => null);
  const detail = data && typeof data === "object" ? (data as { detail?: unknown }).detail : null;
  if (typeof detail === "string") return { detail, invalid: null };
  const fields = invalidFields.safeParse(detail);
  // Only the field and the rule: the list also repeats what was sent.
  return { detail: null, invalid: fields.success ? fields.data.map((f) => `${f.loc.join(".")}: ${f.msg}`).join("; ") : null };
}
