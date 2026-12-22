import { XMLParser } from "fast-xml-parser";
import type { FlowKind } from "@/modules/money/db/schema";

// IBKR's Flex Web Service: ask for a saved report by its query ID, then collect
// it as XML a few seconds later.

const BASE = "https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService";

export class FlexError extends Error {}

type Attrs = Record<string, string | undefined>;
type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  parseAttributeValue: false,
  parseTagValue: false,
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What to tell the person for the refusals they can do something about. */
const REFUSALS: Record<string, string> = {
  "1012": "The IBKR token has expired. Make a new one in Client Portal.",
  "1013": "IBKR refuses this token from our server's address. Remove the IP restriction on it.",
  "1014": "IBKR doesn't know this query ID.",
  "1015": "IBKR says this token isn't valid.",
};
/** Busy, still generating, or asked too often: worth another try. */
const RETRY = new Set(["1001", "1004", "1005", "1006", "1007", "1008", "1009", "1018", "1019", "1021"]);

export async function fetchStatement(
  token: string,
  queryId: string,
  { get = fetch, pause = 6_000, attempts = 8 }: { get?: typeof fetch; pause?: number; attempts?: number } = {},
): Promise<FlexStatement[]> {
  const call = async (path: string, q: string) => {
    let res: Response;
    try {
      res = await get(`${BASE}/${path}?${new URLSearchParams({ t: token, q, v: "3" })}`, {
        headers: { "User-Agent": "Doppelganger/1.0" },
        signal: AbortSignal.timeout(60_000),
        cache: "no-store",
      });
    } catch {
      // The address holds the token, so the original error must not be logged.
      throw new FlexError("IBKR couldn't be reached.");
    }
    if (!res.ok) throw new FlexError(`IBKR answered ${res.status}.`);
    return parser.parse(await res.text()) as Node;
  };

  let reference: string | null = null;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await wait(pause);
    const doc: Node = reference ? await call("GetStatement", reference) : await call("SendRequest", queryId);
    if (doc.FlexQueryResponse) return readStatements(doc);
    const answer = (doc.FlexStatementResponse ?? {}) as Record<string, string | undefined>;
    if (answer.Status === "Success" && answer.ReferenceCode) {
      reference = answer.ReferenceCode;
      continue;
    }
    const code = answer.ErrorCode ?? "";
    if (!RETRY.has(code)) {
      throw new FlexError(REFUSALS[code] ?? `IBKR refused the request${code ? ` (error ${code})` : ""}.`);
    }
  }
  throw new FlexError("IBKR's report wasn't ready in time. It will be tried again tomorrow.");
}

export type FlexStatement = {
  accountId: string;
  currency: string;
  /** Net asset value at the end of each day, in the account's currency. */
  values: { day: string; value: number }[];
  /** Null when the report leaves the section out, which isn't the same as none. */
  positions: Position[] | null;
  /** How many holdings came with each figure a cost can be read from; for finding out why one is missing. */
  costFields: Record<string, number>;
  trades: Trade[];
  flows: Flow[];
};
type Position = {
  externalId: string;
  symbol: string;
  name: string;
  currency: string;
  quantity: number;
  price: number;
  value: number;
  cost: number | null;
  fxToAccount: number;
  day: string;
};
type Trade = {
  externalId: string;
  day: string;
  symbol: string;
  name: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  currency: string;
};
type Flow = { externalId: string; day: string; kind: FlowKind; amount: number; description: string };

export const parseFlex = (xml: string) => readStatements(parser.parse(xml) as Node);

function readStatements(doc: Node): FlexStatement[] {
  const root = doc.FlexQueryResponse as Node | undefined;
  const statements = list((root?.FlexStatements as Node | undefined)?.FlexStatement);
  if (!statements.length) throw new FlexError("IBKR's report was empty.");
  return statements.map(readStatement);
}

function readStatement(s: Node): FlexStatement {
  const accountId = String(s.accountId ?? "");
  const currency = (s.AccountInformation as Attrs | undefined)?.currency;
  const nav = rows(s, "EquitySummaryInBase", "EquitySummaryByReportDateInBase");
  const missing = [
    !currency && "Account Information",
    !nav && "Net Asset Value (NAV) in Base",
    !("OpenPositions" in s) && "Open Positions",
  ].filter(Boolean);
  if (!accountId || missing.length) {
    throw new FlexError(`The IBKR query is missing: ${missing.join(", ") || "the account ID"}. Add it to the query's sections.`);
  }
  const open = rows(s, "OpenPositions", "OpenPosition");
  // Lots repeat the summary row they belong to.
  const held = open?.filter((r) => !r.levelOfDetail || r.levelOfDetail === "SUMMARY") ?? null;
  const lots = Map.groupBy(open?.filter((r) => r.levelOfDetail === "LOT") ?? [], (r) => r.conid);
  return {
    accountId,
    currency: currency!,
    values: nav!.flatMap((r) => {
      const [on, value] = [day(r.reportDate), num(r.total)];
      return on && value !== null ? [{ day: on, value }] : [];
    }),
    positions:
      held?.flatMap((r) => {
        const [quantity, price, value, on] = [num(r.position), num(r.markPrice), num(r.positionValue), day(r.reportDate)];
        if (quantity === null || price === null || value === null || !on || !r.conid) return [];
        return [
          {
            externalId: r.conid,
            symbol: r.symbol || r.conid,
            name: r.description || r.symbol || r.conid,
            currency: r.currency || currency!,
            quantity,
            price,
            value,
            cost: costOf(r, lots.get(r.conid) ?? [], quantity, value),
            fxToAccount: num(r.fxRateToBase) ?? 1,
            day: on,
          },
        ];
      }) ?? null,
    costFields: Object.fromEntries(
      COST_FIELDS.map((name) => [name, held?.filter((r) => num(r[name])).length ?? 0]),
    ),
    trades: (rows(s, "Trades", "Trade") ?? [])
      .filter((r) => !r.levelOfDetail || r.levelOfDetail === "EXECUTION")
      .flatMap((r) => {
        const [quantity, price, on] = [num(r.quantity), num(r.tradePrice), day(r.tradeDate ?? r.dateTime)];
        // Converting cash between currencies is not an investment.
        if (!r.tradeID || quantity === null || price === null || !on || r.assetCategory === "CASH") return [];
        return [
          {
            externalId: r.tradeID,
            day: on,
            symbol: r.symbol || r.conid || "?",
            name: r.description || r.symbol || "",
            side: quantity < 0 || r.buySell?.startsWith("SELL") ? ("sell" as const) : ("buy" as const),
            quantity: Math.abs(quantity),
            price,
            fee: Math.abs(num(r.ibCommission) ?? 0),
            currency: r.currency || currency!,
          },
        ];
      }),
    flows: (rows(s, "CashTransactions", "CashTransaction") ?? [])
      .filter((r) => !r.levelOfDetail || r.levelOfDetail === "DETAIL")
      .flatMap((r) => {
        const [amount, on, kind] = [num(r.amount), day(r.dateTime ?? r.reportDate), flowKind(r.type ?? "")];
        if (!r.transactionID || amount === null || !on || !kind) return [];
        return [
          {
            externalId: r.transactionID,
            day: on,
            kind,
            amount: amount * (num(r.fxRateToBase) ?? 1),
            description: r.description || r.type || "",
          },
        ];
      }),
  };
}

const COST_FIELDS = ["costBasisMoney", "costBasisPrice", "openPrice", "fifoPnlUnrealized"] as const;

/**
 * What a holding cost, or null when the report doesn't say. IBKR fills in "0"
 * where it has no figure, which isn't the same as paying nothing, so a zero is
 * passed over for the next field that can tell.
 */
function costOf(r: Attrs, lots: Attrs[], quantity: number, value: number): number | null {
  const each = num(r.costBasisPrice) || num(r.openPrice);
  const gain = num(r.fifoPnlUnrealized);
  return (
    num(r.costBasisMoney) ||
    (each && each * quantity * (num(r.multiplier) || 1)) ||
    lots.reduce((sum, lot) => sum + (num(lot.costBasisMoney) ?? 0), 0) ||
    (gain && value - gain) ||
    null
  );
}

function flowKind(type: string): FlowKind | null {
  if (/deposit|withdrawal/i.test(type)) return "deposit";
  if (/dividend/i.test(type)) return "dividend";
  if (/withholding|tax/i.test(type)) return "tax";
  if (/interest/i.test(type)) return "interest";
  if (/fee|commission/i.test(type)) return "fee";
  return null;
}

const list = (v: unknown): Node[] => (Array.isArray(v) ? v : v ? [v as Node] : []);
/** A section's rows, or null when the report has no such section. */
function rows(s: Node, section: string, row: string): Attrs[] | null {
  if (!(section in s)) return null;
  return list((s[section] as Node | "")?.[row as never]) as Attrs[];
}
function num(v: string | undefined): number | null {
  if (v === undefined || v.trim() === "") return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
/** "20261222", "2026-12-22" and either followed by a time. */
function day(v: string | undefined): string | null {
  const m = v?.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
