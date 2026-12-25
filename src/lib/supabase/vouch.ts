import { createHmac, randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { equalsConstantTime } from "@/lib/cron-auth";

/**
 * How proxy.ts tells the page behind it who is signed in, so that the page
 * needn't ask the sign-in server a second time.
 *
 * The note is sealed with a key made when this process starts and never written
 * down. Anyone can send a header by this name, but only this process can seal
 * one, whichever addresses the proxy runs on. A note that doesn't check out
 * counts as none, and the page asks the sign-in server itself.
 */
export const VERIFIED_USER_HEADER = "x-sb-verified-user";

// On globalThis, because the proxy and the pages are bundled apart.
const KEY = Symbol.for("doppelganger.vouch");
const store = globalThis as { [KEY]?: Buffer };
const key = () => (store[KEY] ??= randomBytes(32));

const sealOf = (body: string) => createHmac("sha256", key()).update(body).digest("base64url");

export function vouchFor(user: User): string {
  const body = Buffer.from(JSON.stringify(user)).toString("base64url");
  return `${body}.${sealOf(body)}`;
}

/** Who the proxy says this is, or null when it didn't say. */
export function vouchedUser(headers: Pick<Headers, "get">): User | null {
  const [body, seal, ...rest] = (headers.get(VERIFIED_USER_HEADER) ?? "").split(".");
  if (!body || !seal || rest.length || !equalsConstantTime(seal, sealOf(body))) return null;
  const user = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as User;
  return user.id ? user : null;
}
