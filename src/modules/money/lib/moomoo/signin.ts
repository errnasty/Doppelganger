import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { BrokerDeclined, BrokerSignedOut } from "@/modules/money/lib/answers";
import { reason, signinServer, token, toTokens, type Tokens } from "@/modules/money/lib/oauth";

// Signing in to moomoo: the person approves this app on moomoo's own page, which
// sends their browser back here with a code to swap for a token (OAuth 2.1 with
// PKCE). No password and no private key ever comes here.

export const MOOMOO = () => (process.env.MOOMOO_URL ?? "https://webapi.moomoo.com").replace(/\/+$/, "");
/** Signing in on moomoo's page, and here again if need be, can take a while. */
const PATIENCE = 60 * 60_000;

const { form, json, read } = signinServer("moomoo");

export type Pending = {
  clientId: string;
  /** Comes back with the person, to tell their sign-in from anyone else's. */
  state: string;
  /** Proves that whoever swaps the code is whoever asked for it. */
  verifier: string;
  returnTo: string;
  expiresAt: number;
};

const secret = () => randomBytes(32).toString("base64url");

/**
 * Prepares a sign-in. This app introduces itself anew each time, because moomoo
 * ties an introduction to the address the person comes back to.
 */
export async function startSignin(returnTo: string): Promise<Pending> {
  const answer = await json(`${MOOMOO()}/oauth2/register`, {
    client_name: "Doppelganger",
    redirect_uris: [returnTo],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  });
  const { client_id: clientId } = read(z.object({ client_id: z.string().min(1) }), "registering", answer);
  return { clientId, state: secret(), verifier: secret(), returnTo, expiresAt: Date.now() + PATIENCE };
}

/** Where the person approves it. */
export const approveLink = (p: Pending) =>
  `${MOOMOO()}/oauth2/authorize/confirm?${new URLSearchParams({
    client_id: p.clientId,
    code_challenge: createHash("sha256").update(p.verifier).digest("base64url"),
    code_challenge_method: "S256",
    redirect_uri: p.returnTo,
    response_type: "code",
    state: p.state,
  })}`;

/** Swaps the code the person came back with for a token that can only read. */
export async function finishSignin(p: Pending, code: string): Promise<Tokens> {
  const answer = await form(`${MOOMOO()}/oauth2/token`, {
    grant_type: "authorization_code",
    code,
    client_id: p.clientId,
    redirect_uri: p.returnTo,
    code_verifier: p.verifier,
  });
  if (reason(answer) === "invalid_grant") throw new BrokerDeclined("moomoo's approval ran out before it got here. Start again.");
  const said = read(token, "collecting the token", answer);
  const granted = said.scope?.split(/[\s,]+/).filter(Boolean) ?? [];
  // moomoo has no way to hand a token back, so one that can trade is thrown away unkept.
  if (granted.includes("trade:write")) {
    throw new BrokerDeclined("Trading was allowed on moomoo's page. Start again and leave trade:write off: this app only reads.");
  }
  if (!granted.includes("trade:read")) {
    throw new BrokerDeclined("Reading your account wasn't allowed on moomoo's page. Start again and allow trade:read.");
  }
  return toTokens(said);
}

/** moomoo keeps the same renewal token until it ends, by default after 14 days. */
export async function renew(clientId: string, tokens: Tokens): Promise<Tokens> {
  if (!tokens.refresh) throw new BrokerSignedOut("moomoo");
  const answer = await form(`${MOOMOO()}/oauth2/token`, {
    grant_type: "refresh_token",
    refresh_token: tokens.refresh,
    client_id: clientId,
  });
  if (answer.status === 401 || /^invalid_(grant|client)$/.test(reason(answer))) throw new BrokerSignedOut("moomoo");
  return toTokens(read(token, "renewing the token", answer), tokens);
}
