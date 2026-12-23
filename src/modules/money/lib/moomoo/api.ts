import { BrokerError, row, text, TokenRefused } from "@/modules/money/lib/answers";
import { MOOMOO } from "@/modules/money/lib/moomoo/signin";

/** Everything this app ever asks for, all of it below /accounts. Each one only reads. */
export type Path = "/authorized_trd_accs" | `/${string}/${"funds" | "positions" | "orders_history" | "cash_logs"}`;

/** moomoo allows 100 questions a minute, and a first update can come close. */
const TRIES = 3;
const pause = (res: Response) => {
  const asked = Number(res.headers.get("Retry-After") ?? NaN);
  return new Promise((done) => setTimeout(done, Math.min(Number.isFinite(asked) ? asked : 10, 30) * 1000));
};

/** One question to moomoo, answered with its `d`. */
export async function ask(access: string, path: Path, about: Record<string, string | number> = {}): Promise<unknown> {
  const query = new URLSearchParams(Object.entries(about).map(([k, v]) => [k, String(v)]));
  for (let tried = 1; ; tried++) {
    let res: Response;
    try {
      res = await fetch(`${MOOMOO()}/api/v1.0/accounts${path}${query.size ? `?${query}` : ""}`, {
        headers: { Authorization: `Bearer ${access}` },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new BrokerError("moomoo couldn't be reached. Try again in a minute.");
    }
    const said = row(await res.json().catch(() => null));
    const code = text(said.errcode ?? said.code);
    if (res.status === 429 || code === "-12011") {
      if (tried === TRIES) throw new BrokerError("moomoo is getting too many questions at once. Try again in a few minutes.");
      await pause(res);
      continue;
    }
    if (res.status === 401 || code === "-12006" || code === "-12102") throw new TokenRefused();
    if (res.status === 439 || code === "-12009" || code === "485210003") {
      throw new BrokerError("moomoo says this sign-in may not read your account. Connect again, pick your account and allow trade:read.");
    }
    if (res.ok && said.s === "ok") return said.d;
    // moomoo's own words can repeat an account number, so the log gets them without digits.
    const why = text(said.errmsg ?? said.message).replace(/\d{4,}/g, "…").slice(0, 160);
    throw new Error(`moomoo's ${path.split("/").at(-1)} answered ${res.status} ${code}: ${why}`);
  }
}
