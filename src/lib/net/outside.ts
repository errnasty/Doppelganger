import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/** Addresses that aren't on the public web: this machine, its neighbours, and what hosts keep for themselves. */
const CLOSED_V4 = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24",
  "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
];
/** The last three can wrap one of the above. */
const CLOSED_V6 = ["::/127", "100::/64", "2001:db8::/32", "fc00::/7", "fe80::/10", "fec0::/10", "ff00::/8", "64:ff9b::/96", "64:ff9b:1::/48", "2002::/16"];

const closed = new BlockList();
for (const [list, family] of [[CLOSED_V4, "ipv4"], [CLOSED_V6, "ipv6"]] as const) {
  for (const range of list) {
    const [net, bits] = range.split("/");
    closed.addSubnet(net, Number(bits), family);
  }
}

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  // An IPv4 address written as IPv6 is matched against the IPv4 list.
  return family === 4 ? !closed.check(ip, "ipv4") : family === 6 && !closed.check(ip, "ipv6");
}

/** Its message is shown to people. */
export class NotPublicError extends Error {
  constructor() {
    super("That address isn't on the public web");
    this.name = "NotPublicError";
  }
}

export class TooLargeError extends Error {
  constructor() {
    super("That page is too large to read");
    this.name = "TooLargeError";
  }
}

async function mustBePublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new NotPublicError();
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // A name nobody knows is left to fetch, which says so in its own words.
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addresses.every(isPublicAddress)) throw new NotPublicError();
}

export type Outside = { ok: boolean; status: number; headers: Headers; /** Where it ended up. */ url: string; text: string };

const MOST_HOPS = 5;

/**
 * Reads a page or feed at an address that came from a person or another site.
 * Every address on the way has to be on the public web, and the answer has to
 * arrive in time and stay within `maxBytes`. A slow one throws a TimeoutError.
 */
export async function fetchOutside(
  address: string,
  { headers, timeoutMs, maxBytes }: { headers: Record<string, string>; timeoutMs: number; maxBytes: number },
): Promise<Outside> {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(address);
  for (let hop = 0; hop <= MOST_HOPS; hop++) {
    await mustBePublic(url);
    const res = await fetch(url, { headers, redirect: "manual", signal });
    const next = res.status >= 300 && res.status < 400 && res.status !== 304 ? res.headers.get("location") : null;
    if (next) {
      await res.body?.cancel();
      url = new URL(next, url);
      continue;
    }
    // An unwanted page's text is no use to anyone.
    if (!res.ok) await res.body?.cancel();
    return { ok: res.ok, status: res.status, headers: res.headers, url: url.toString(), text: res.ok ? await readText(res, maxBytes) : "" };
  }
  throw new Error("It sends visitors round in circles");
}

async function readText(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const decoder = new TextDecoder();
  let [text, size] = ["", 0];
  // Leaving the loop early closes the connection.
  for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    if (size > maxBytes) throw new TooLargeError();
    text += decoder.decode(part, { stream: true });
  }
  return text + decoder.decode();
}
