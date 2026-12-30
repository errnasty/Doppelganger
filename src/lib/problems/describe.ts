/**
 * Turns anything thrown into two texts: `reason`, which a person can act on,
 * and `detail`, for whoever debugs it. Neither carries what the person entered:
 * query parameters are dropped and anything like an address, a token or a long
 * number is masked.
 */
export type Description = { reason: string; detail: string };

/** The reason when nothing about the error says more. */
export const UNEXPLAINED = "Something went wrong on the server.";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A short code to read out or search a log for. No lookalike letters. */
export function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % LETTERS.length]).join("");
}

export function redact(text: string): string {
  return text
    .replace(/\/\/[^\s/@]+@/g, "//[hidden]@")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    // A reply that couldn't be read is quoted whole, and may repeat private text.
    .replace(/(JSON parsing failed: Text: |Value: )[\s\S]*?(?=\.\n?Error message: |$)/g, "$1[hidden]")
    .replace(/(?:\.\.\.)?"[^\n]*"(?:\.\.\.)? is not valid JSON/g, "[hidden] is not valid JSON")
    // Postgres quotes the value it couldn't read.
    .replace(/(invalid input [^:]*: |out of range[^:]*: )".*"/g, '$1"[hidden]"')
    .replace(/\b(sk|pk|rk)-[\w-]{8,}/g, "[key]")
    .replace(/\beyJ[\w-]+(\.[\w-]+)*/g, "[token]")
    .replace(/\b(bearer|token|key|secret|password)(["']?\s*[:=]\s*["']?|\s+)[^\s"',;]{6,}/gi, "$1$2[hidden]")
    .replace(/(?<![\w-])\d{6,}(?![\w-])/g, "[number]");
}

const NO_CONNECTION = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|EPIPE|CONNECTION_(CLOSED|ENDED|DESTROYED)|CONNECT_TIMEOUT|^57P0|^08/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function describe(err: unknown): Description {
  const lines: string[] = [];
  let reason = UNEXPLAINED;
  // An error and what caused it, outermost first.
  for (let e: unknown = err, depth = 0; e !== undefined && e !== null && depth < 4; depth++) {
    const code = isObject(e) && typeof e.code === "string" ? e.code : null;
    // The AI library puts the answer's status here.
    const status = isObject(e) && typeof e.statusCode === "number" ? e.statusCode : null;
    const text = e instanceof Error ? `${e.name}: ${e.message}` : String(isObject(e) ? (e.message ?? "unknown") : e);
    // Drizzle repeats the values it was given after "params:".
    lines.push([code, status, redact(text.split(/\nparams:/)[0]).slice(0, 600)].filter(Boolean).join(" "));
    if (isObject(e)) {
      const { table_name: table, column_name: column, constraint_name: constraint } = e;
      const where = Object.entries({ table, column, constraint }).filter(([, v]) => typeof v === "string");
      if (where.length) lines.push(where.map(([k, v]) => `${k} ${v}`).join(", "));
    }
    if (code && NO_CONNECTION.test(code)) reason = "A server it depends on can't be reached.";
    else if (code === "42P01" || code === "42703") reason = "The database is missing an update.";
    else if (code === "57014" || (e instanceof Error && /Timeout/.test(e.name))) reason = "It took too long.";
    else if (status === 401 || status === 403) reason = "The AI service refused this server's key.";
    else if (status === 402) reason = "The AI service is out of credit.";
    else if (status === 404) reason = "The AI service no longer offers this model.";
    else if (status === 429) reason = "The AI service is busy or out of credit.";
    e = isObject(e) ? (e.cause ?? e.lastError) : undefined;
  }
  return { reason, detail: redact(lines.join("\n")).slice(0, 4000) };
}
