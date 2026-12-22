import { z } from "zod";

// Signing in to Tiger Brokers the way its own tools do: Tiger shows the person
// a page to approve this app on, and hands over a token that can only read.
// No password and no private key ever comes here.

const ISSUER = () => (process.env.TIGER_SIGNIN_URL ?? "https://openapi-oauth2.tigerfintech.com").replace(/\/+$/, "");
const DEVICE = "urn:ietf:params:oauth:grant-type:device_code";
const NAME = "Doppelganger";

/** Something the person can act on, in words for them. */
export class TigerError extends Error {}
/** The person's answer on Tiger's page was no, or more than this app may have. */
export class TigerDeclined extends TigerError {}
/** Tiger no longer accepts the sign-in. Only signing in again helps. */
export class TigerSignedOut extends TigerError {
  constructor() {
    super("Tiger has signed you out. Sign in again to keep your holdings up to date.");
  }
}

export type Tokens = { access: string; refresh?: string; expiresAt: number };
export type Pending = {
  deviceCode: string;
  userCode: string;
  link: string;
  /** The link already carries the code, so there's nothing to type. */
  filledIn: boolean;
  expiresAt: number;
  /** Seconds between two questions; Tiger can ask for more. */
  every: number;
};

/** Every address is Tiger's to give, but none of them may send a token in the clear. */
const address = z.string().refine((url) => {
  if (!URL.canParse(url)) return false;
  const { protocol, origin } = new URL(url);
  return protocol === "https:" || origin === new URL(ISSUER()).origin;
}, "isn't a safe address");

const metadata = z.object({
  token_endpoint: address,
  registration_endpoint: address,
  device_authorization_endpoint: address,
  revocation_endpoint: address.optional(),
  scopes_supported: z.array(z.string()).optional(),
});
const registration = z.object({ client_id: z.string().min(1) });
const device = z.object({
  device_code: z.string().min(1),
  user_code: z.string().min(1),
  verification_uri: address,
  verification_uri_complete: address.nullish(),
  expires_in: z.coerce.number().positive().nullish(),
  interval: z.coerce.number().positive().nullish(),
});
const token = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).nullish(),
  expires_in: z.coerce.number().positive().nullish(),
  scope: z.string().nullish(),
});

type Answer = { ok: boolean; status: number; body: unknown };

async function send(url: string, init?: RequestInit): Promise<Answer> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    // What was sent can hold a token, so the original error isn't passed on.
    throw new TigerError("Tiger's sign-in page couldn't be reached. Try again in a minute.");
  }
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
}

const form = (url: string, fields: Record<string, string>) =>
  send(url, { method: "POST", body: new URLSearchParams(fields) });

/** The answer in the shape it should have, or an error that names the step but no contents. */
function read<S extends z.ZodTypeAny>(schema: S, step: string, answer: Answer): z.infer<S> {
  const parsed = answer.ok ? schema.safeParse(answer.body) : null;
  if (parsed?.success) return parsed.data;
  const why = parsed ? parsed.error.issues.map((i) => i.path.join(".")).join(", ") : `${answer.status} ${reason(answer)}`;
  throw new Error(`Tiger sign-in, ${step}: ${why}`);
}

const reason = ({ body }: Answer) => {
  const said = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof said === "string" ? said.slice(0, 60) : "";
};

const discover = async () => read(metadata, "addresses", await send(`${ISSUER()}/.well-known/oauth-authorization-server`));

/** Reading the account and its orders. Never prices, which cost extra, and never trading. */
const wanted = (offered: string[] = []) => {
  const reads = offered.filter((s) => s.endsWith(":read") && !s.includes("quote"));
  return (reads.length ? reads : ["api.account:read", "api.trade:read"]).join(" ");
};

async function register(endpoint: string): Promise<string> {
  const answer = await send(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: NAME,
      // Tiger insists on one. It's never used: this app asks for a code instead.
      redirect_uris: ["http://127.0.0.1/callback"],
      grant_types: ["authorization_code", "refresh_token", DEVICE],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  return read(registration, "registering", answer).client_id;
}

/** Asks Tiger for a code the person can approve. `known` is the ID this app had for them before. */
export async function startSignin(known: string | null): Promise<{ clientId: string; pending: Pending }> {
  const at = await discover();
  const scope = wanted(at.scopes_supported);
  const ask = (id: string) => form(at.device_authorization_endpoint, { client_id: id, scope });
  let clientId = known ?? (await register(at.registration_endpoint));
  let answer = await ask(clientId);
  if (known && reason(answer) === "invalid_client") {
    clientId = await register(at.registration_endpoint);
    answer = await ask(clientId);
  }
  const said = read(device, "asking for a code", answer);
  return {
    clientId,
    pending: {
      deviceCode: said.device_code,
      userCode: said.user_code,
      link: said.verification_uri_complete ?? said.verification_uri,
      filledIn: Boolean(said.verification_uri_complete),
      expiresAt: Date.now() + (said.expires_in ?? 600) * 1000,
      every: said.interval ?? 5,
    },
  };
}

export type Checked = { state: "waiting"; every: number } | { state: "expired" } | { state: "in"; tokens: Tokens };

/** Asks once whether the person has approved it yet. */
export async function checkSignin(clientId: string, pending: Pending): Promise<Checked> {
  if (Date.now() >= pending.expiresAt) return { state: "expired" };
  const at = await discover();
  const answer = await form(at.token_endpoint, { grant_type: DEVICE, device_code: pending.deviceCode, client_id: clientId });
  switch (answer.ok ? "" : reason(answer)) {
    case "authorization_pending":
      return { state: "waiting", every: pending.every };
    case "slow_down":
      return { state: "waiting", every: pending.every + 5 };
    case "expired_token":
      return { state: "expired" };
    case "access_denied":
      throw new TigerDeclined("The sign-in was turned down on Tiger's page. Start again if you didn't mean to.");
  }
  const said = read(token, "collecting the token", answer);
  const tokens = toTokens(said);
  const granted = said.scope?.split(/[\s,]+/) ?? [];
  if (granted.some((s) => s.endsWith(":write"))) {
    // More than was asked for. A token that can trade is never kept.
    await revoke(clientId, tokens);
    throw new TigerDeclined("Tiger's page had trading switched on. Start again and leave Trade execution off: this app only reads.");
  }
  return { state: "in", tokens };
}

const toTokens = (said: z.infer<typeof token>, before?: Tokens): Tokens => ({
  access: said.access_token,
  refresh: said.refresh_token ?? before?.refresh,
  expiresAt: Date.now() + (said.expires_in ?? 3600) * 1000,
});

export async function renew(clientId: string, tokens: Tokens): Promise<Tokens> {
  if (!tokens.refresh) throw new TigerSignedOut();
  const at = await discover();
  const answer = await form(at.token_endpoint, {
    grant_type: "refresh_token",
    refresh_token: tokens.refresh,
    client_id: clientId,
  });
  if (!answer.ok && /^invalid_(grant|client)$/.test(reason(answer))) throw new TigerSignedOut();
  return toTokens(read(token, "renewing the token", answer), tokens);
}

/** Tells Tiger to forget the token. Best effort: ours is deleted whatever Tiger answers. */
export async function revoke(clientId: string, tokens: Tokens): Promise<boolean> {
  try {
    const at = await discover();
    if (!at.revocation_endpoint) return false;
    const answer = await form(at.revocation_endpoint, {
      token: tokens.refresh ?? tokens.access,
      token_type_hint: tokens.refresh ? "refresh_token" : "access_token",
      client_id: clientId,
    });
    return answer.ok;
  } catch {
    return false;
  }
}
