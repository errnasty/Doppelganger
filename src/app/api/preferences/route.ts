import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { savePreferences } from "@/lib/preferences/account";
import { parseEdit } from "@/lib/preferences/schema";
import { failed } from "@/lib/problems/report";

/** Far more than a full record with the one it started from, far less than would burden the database. */
const MAX_BYTES = 64_000;

/** Keeps how someone shaped the app in their account. The user comes from the session only. */
export async function PUT(req: Request) {
  const { user, error } = await getApiUser();
  if (!user) return NextResponse.json({ error: error.message }, { status: error.status });

  const body = await req.text();
  if (body.length > MAX_BYTES) return NextResponse.json({ error: "Too large" }, { status: 413 });
  let given: unknown = null;
  try {
    given = JSON.parse(body);
  } catch {
    // Handled just below, like anything else that isn't a record.
  }
  const record = parseEdit(given);
  if (!record) return NextResponse.json({ error: "Invalid preferences" }, { status: 400 });

  try {
    return NextResponse.json({ record: await savePreferences(user.id, record) });
  } catch (err) {
    return NextResponse.json({ error: await failed("Settings: saving", err, "Couldn't save your settings", user.id) }, { status: 500 });
  }
}
