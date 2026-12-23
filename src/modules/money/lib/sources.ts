import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { quietFor, type Source } from "@/lib/sources";
import { count as plural } from "@/lib/ui/count";
import { accounts, emailIngestLog, statementImports } from "@/modules/money/db/schema";
import { getAlerts, getBrokers, type Moomoo, type Tiger } from "@/modules/money/store";

/** Brokers are asked once a day. Two missed days is worth saying. */
const BROKER_HOURS = 60;

/** What brings payments and investments in, and when each last did. */
export async function moneySources(userId: string): Promise<Source[]> {
  const [alerts, [waiting], [file], { ibkr, tiger, moomoo }] = await Promise.all([
    getAlerts(userId),
    db
      .select({ n: count() })
      .from(emailIngestLog)
      .where(and(eq(emailIngestLog.userId, userId), eq(emailIngestLog.status, "waiting"))),
    db
      .select({ at: statementImports.createdAt, account: accounts.name })
      .from(statementImports)
      .innerJoin(accounts, eq(accounts.id, statementImports.accountId))
      .where(eq(statementImports.userId, userId))
      .orderBy(desc(statementImports.createdAt))
      .limit(1),
    getBrokers(userId),
  ]);
  const broker = (id: string, name: string, on: boolean, at: Date | null, error: string | null): Source => {
    const quiet = on && !error && quietFor(at, BROKER_HOURS);
    return {
      id,
      name,
      state: !on ? "off" : error || quiet ? "problem" : "working",
      at,
      says: error ?? (quiet ? "The daily update hasn't worked for a while. Open Investments and tap Update now." : null),
      href: "/money/investments",
    };
  };
  /** A broker with a sign-in of its own, which can end. */
  const signedInTo = (id: string, name: string, short: string, b: Tiger | Moomoo | null) =>
    broker(
      id,
      name,
      Boolean(b?.signedIn || b?.lastSyncAt),
      b?.lastSyncAt ?? null,
      b && !b.signedIn && b.lastSyncAt ? `${short} signed you out. Sign in again.` : (b?.lastError ?? null),
    );
  const at = alerts?.lastReceivedAt ?? null;
  return [
    {
      id: "alerts",
      name: "Bank alerts",
      state: !alerts ? "off" : waiting.n ? "problem" : at ? "working" : "waiting",
      at,
      says: waiting.n
        ? `${plural(waiting.n, "email")} couldn't be added without you.`
        : alerts && !at
          ? "No alert has arrived yet."
          : null,
      href: waiting.n ? "/money/transactions?review=1" : "/money/alerts",
    },
    {
      id: "files",
      name: "Bank files",
      state: file ? "working" : "off",
      at: file?.at ?? null,
      says: file ? `Into ${file.account}. You add these yourself.` : null,
      href: "/money/transactions/import",
    },
    broker("ibkr", "Interactive Brokers", ibkr !== null, ibkr?.lastSyncAt ?? null, ibkr?.lastError ?? null),
    signedInTo("tiger", "Tiger Brokers", "Tiger", tiger),
    signedInTo("moomoo", "moomoo", "moomoo", moomoo),
  ];
}
