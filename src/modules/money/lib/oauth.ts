import { z } from "zod";
import { BrokerError } from "@/modules/money/lib/answers";

// Talking to a broker's sign-in server.

export type Tokens = { access: string; refresh?: string; expiresAt: number };
export type Answer = { ok: boolean; status: number; body: unknown };

/** The server's own short word for what went wrong, such as "invalid_grant". */
export const reason = ({ body }: Answer) => {
  const said = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof said === "string" ? said.slice(0, 60) : "";
};

export const token = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).nullish(),
  expires_in: z.coerce.number().positive().nullish(),
  scope: z.string().nullish(),
});

/** A server that leaves the renewal token out means the one before still counts. */
export const toTokens = (said: z.infer<typeof token>, before?: Tokens): Tokens => ({
  access: said.access_token,
  refresh: said.refresh_token ?? before?.refresh,
  expiresAt: Date.now() + (said.expires_in ?? 3600) * 1000,
});

export function signinServer(broker: string) {
  async function send(url: string, init?: RequestInit): Promise<Answer> {
    let res: Response;
    try {
      res = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    } catch {
      // What was sent can hold a token, so the original error isn't passed on.
      throw new BrokerError(`${broker}'s sign-in page couldn't be reached. Try again in a minute.`);
    }
    return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
  }
  return {
    send,
    form: (url: string, fields: Record<string, string>) => send(url, { method: "POST", body: new URLSearchParams(fields) }),
    json: (url: string, fields: object) =>
      send(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) }),
    /** The answer in the shape it should have, or an error that names the step but no contents. */
    read<S extends z.ZodTypeAny>(schema: S, step: string, answer: Answer): z.infer<S> {
      const parsed = answer.ok ? schema.safeParse(answer.body) : null;
      if (parsed?.success) return parsed.data;
      const why = parsed ? parsed.error.issues.map((i) => i.path.join(".")).join(", ") : `${answer.status} ${reason(answer)}`;
      throw new Error(`${broker} sign-in, ${step}: ${why}`);
    },
  };
}
