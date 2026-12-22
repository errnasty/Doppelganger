import { TigerError } from "@/modules/money/lib/tiger/signin";

const GATEWAY = () => process.env.TIGER_API_URL ?? "https://openapi.tigerfintech.com/gateway";

/** The token isn't accepted. Renewing it may help. */
export class TokenRefused extends Error {}

/** Everything this app ever asks for. Each one only reads. */
export type Method = "accounts" | "prime_assets" | "positions" | "analytics_asset" | "filled_orders" | "fund_details";

const REFUSED: Record<string, string> = {
  "4": "Tiger says this sign-in may not read your account. Connect again and allow account access.",
  "5": "Tiger is getting too many questions at once. Try again in a few minutes.",
};

/** One question to Tiger, answered with its `data`. */
export async function ask(method: Method, about: Record<string, unknown>, access: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(GATEWAY(), {
      method: "POST",
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json;charset=UTF-8" },
      body: JSON.stringify({
        method,
        charset: "UTF-8",
        version: "1.0",
        timestamp: new Date().toISOString().slice(0, 19).replace("T", " "),
        biz_content: JSON.stringify(about),
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new TigerError("Tiger couldn't be reached. Try again in a minute.");
  }
  if (res.status === 401) throw new TokenRefused();
  const said = parse(await res.text());
  if (!res.ok || !said || typeof said !== "object") throw new Error(`Tiger's ${method} answered ${res.status}`);
  const { code, message, data } = said as { code?: unknown; message?: unknown; data?: unknown };
  if (String(code) !== "0") {
    const known = REFUSED[String(code)];
    // Tiger's own words can repeat the account number, so only the log gets a part of them.
    if (known) throw new TigerError(known);
    throw new Error(`Tiger's ${method} answered code ${code}: ${String(message ?? "").replace(/\d{5,}/g, "…").slice(0, 160)}`);
  }
  return typeof data === "string" ? parse(data) : data;
}

type Source = { source: string };

/** Order numbers are longer than JavaScript can count, so those stay text. */
export function parse(text: string): unknown {
  try {
    return JSON.parse(text, ((_key: string, value: unknown, context?: Source) =>
      typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value) ? (context?.source ?? String(value)) : value) as (
      this: unknown,
      key: string,
      value: unknown,
    ) => unknown);
  } catch {
    return null;
  }
}
