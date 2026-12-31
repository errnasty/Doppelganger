import { getApiUser, inSample } from "@/lib/auth";
import { hiddenTabs } from "@/lib/flags";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { profiles, userSettings, visits } from "@/lib/db/schema";
import { rowsOf } from "@/lib/export/rows";
import { feedback } from "@/lib/feedback/db";
import { exportStream } from "@/lib/export/stream";
import { describe } from "@/lib/problems/describe";
import { report } from "@/lib/problems/report";
import { todayFor } from "@/lib/profile/timezone";
import { checkRateLimit } from "@/lib/rate-limit";
import { exportBody } from "@/modules/body";
import { exportHome } from "@/modules/home";
import { exportMind } from "@/modules/mind";
import { exportMoney } from "@/modules/money";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** The signed-in person's own copy of everything the app keeps about them, as JSON. */
export async function GET() {
  const { user, sampleOf, error } = await getApiUser();
  if (!user) return new Response(error?.message ?? "Unauthorized", { status: error?.status ?? 401 });
  const userId = user.id;
  if (!(await checkRateLimit(userId, "export", 10, 3600)).allowed) {
    return new Response("That's a lot of copies in an hour. Try again later.", { status: 429 });
  }
  const profile = () =>
    db
      .select({ displayName: profiles.displayName, timezone: profiles.timezone, createdAt: profiles.createdAt })
      .from(profiles)
      .where(eq(profiles.id, userId));
  const day = await todayFor(userId);
  const stream = exportStream(
    { app: "Doppelgänger", format: 1, exportedOn: day, ...((await inSample()) && { sample: true }) },
    {
      // A report belongs to the person, also while they look at sample data.
      account: { profile, settings: rowsOf(userSettings, userId), feedback: rowsOf(feedback, sampleOf ?? userId, ["picture"]), visits: rowsOf(visits, userId) },
      home: exportHome(userId),
      ...(hiddenTabs().includes("body") ? {} : { body: exportBody(userId) }),
      mind: exportMind(userId),
      money: exportMoney(userId),
    },
    (section, err) => `${describe(err).reason} Reference ${report(`Export: ${section}`, err, { userId })}.`,
  );
  return new Response(stream, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="doppelganger-${day}.json"`,
      "cache-control": "no-store",
    },
  });
}
