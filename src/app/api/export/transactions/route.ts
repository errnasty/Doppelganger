import { getApiUser } from "@/lib/auth";
import { sheet } from "@/lib/csv";
import { todayFor } from "@/lib/profile/timezone";
import { transactionRows } from "@/modules/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in person's transactions, for a spreadsheet. */
export async function GET() {
  const { user, error } = await getApiUser();
  if (!user) return new Response(error?.message ?? "Unauthorized", { status: error?.status ?? 401 });
  const [rows, day] = await Promise.all([transactionRows(user.id), todayFor(user.id)]);
  return new Response(sheet(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="transactions-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
