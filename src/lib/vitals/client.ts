import "server-only";
import type { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The one way this app talks to Vitals, the service that owns body data.
 *
 * `vitals()` sends the signed-in user's own token, so Vitals decides whose data
 * it is and nothing here passes a user ID. `vitalsAsService()` is for scheduled
 * jobs, when nobody is signed in: it can only read stats and activities.
 */

export type VitalsProblem = "unconfigured" | "unreachable" | "refused" | "rejected";

export class VitalsError extends Error {
  constructor(
    readonly problem: VitalsProblem,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "VitalsError";
  }
}

export function vitalsConfigured(): boolean {
  return Boolean(process.env.VITALS_API_URL);
}

type Options<S extends z.ZodTypeAny> = {
  schema: S;
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
};

export async function vitals<S extends z.ZodTypeAny>(
  path: string,
  options: Options<S>,
): Promise<z.infer<S>> {
  const supabase = await createSupabaseServerClient();
  // The caller has already verified the user (requireUser). This only reads the
  // token out of the cookie to forward it; Vitals verifies it again.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new VitalsError("refused", "Sign in again to see your body data.", 401);
  return request(path, { Authorization: `Bearer ${token}` }, options);
}

export async function vitalsAsService<S extends z.ZodTypeAny>(
  userId: string,
  path: "/stats" | `/activities?${string}`,
  schema: S,
): Promise<z.infer<S>> {
  const key = process.env.VITALS_SERVICE_KEY;
  if (!key) throw new VitalsError("unconfigured", "VITALS_SERVICE_KEY is not set.");
  return request(
    `/internal/users/${encodeURIComponent(userId)}${path}`,
    { "X-Service-Key": key },
    { schema },
  );
}

async function request<S extends z.ZodTypeAny>(
  path: string,
  headers: Record<string, string>,
  { schema, method = "GET", body, timeoutMs = 15_000 }: Options<S>,
): Promise<z.infer<S>> {
  const base = process.env.VITALS_API_URL;
  if (!base) throw new VitalsError("unconfigured", "Body data isn't set up on this server yet.");

  let response: Response;
  try {
    response = await fetch(`${base.replace(/\/+$/, "")}${path}`, {
      method,
      headers: {
        ...headers,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error(`vitals: ${method} ${path.split("?")[0]} failed:`, err);
    throw new VitalsError("unreachable", "Body data can't be reached right now.");
  }

  if (!response.ok) {
    const detail = await readDetail(response);
    if (response.status === 401 || response.status === 403) {
      // A login route answers 401 for a wrong Garmin password, with its reason.
      throw new VitalsError("refused", detail ?? "Vitals refused this account.", response.status);
    }
    throw new VitalsError(
      response.status >= 500 ? "unreachable" : "rejected",
      detail ?? "Body data can't be reached right now.",
      response.status,
    );
  }
  if (response.status === 204) return schema.parse(null);

  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    console.error(`vitals: unexpected answer from ${path.split("?")[0]}:`, parsed.error.issues);
    throw new VitalsError("unreachable", "Body data came back in a form this app doesn't know.");
  }
  return parsed.data;
}

/** Vitals explains a refusal in `detail`; a validation error sends a list instead. */
async function readDetail(response: Response): Promise<string | null> {
  const data: unknown = await response.json().catch(() => null);
  const detail = data && typeof data === "object" ? (data as { detail?: unknown }).detail : null;
  return typeof detail === "string" ? detail : null;
}
