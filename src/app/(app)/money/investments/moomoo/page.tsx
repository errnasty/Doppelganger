import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { MoomooReturn } from "@/modules/money";

export const metadata = { title: "Connecting moomoo" };

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);

/** moomoo sends people back here with `state`, and a `code` if they said yes. */
export default async function MoomooReturnPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const { state, code } = await searchParams;
  if (!one(state)) redirect("/money/investments");
  return <MoomooReturn state={one(state)!} code={one(code)} />;
}
