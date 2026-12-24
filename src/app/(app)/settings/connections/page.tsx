import { BackLink } from "@/components/back-link";
import { ConnectionList } from "@/components/settings/connections";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { hiddenTabs } from "@/lib/flags";
import { backupSource } from "@/lib/jobs/backup";
import { failed } from "@/lib/problems/report";
import { getTimezone } from "@/lib/profile/timezone";
import type { Source } from "@/lib/sources";
import { bodySources } from "@/modules/body";
import { homeSources } from "@/modules/home";
import { mindSources } from "@/modules/mind";
import { moneySources } from "@/modules/money";

export const metadata = { title: "Connections" };

/** One part that can't be read says so, and the others still show. */
async function read(title: string, userId: string, asked: Promise<Source[]>) {
  try {
    return { title, sources: await asked, problem: null };
  } catch (err) {
    return { title, sources: [], problem: await failed(`Connections: ${title}`, err, `Couldn't check ${title}`, userId) };
  }
}

export default async function ConnectionsPage() {
  const { user } = await requireUser();
  const [timeZone, ...parts] = await Promise.all([
    getTimezone(user.id),
    hiddenTabs().includes("body") ? null : read("Body", user.id, bodySources(user.id)),
    read("Money", user.id, moneySources(user.id)),
    read("Mind", user.id, mindSources(user.id)),
    read("Home", user.id, homeSources(user.id)),
    // Everyone's data is in the copy, but only one person can do something about it.
    isOwner(user.email) ? read("The whole app", user.id, backupSource().then((s) => [s])) : null,
  ]);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-5 py-6 lg:px-6 lg:py-10">
        <BackLink className="mb-3" />
        <header className="mb-6">
          <h1 className="editorial-display text-3xl lg:text-4xl">Connections</h1>
          <p className="mt-2 text-sm text-muted-foreground">What brings your data in, and when each last worked. Select one to set it up or fix it.</p>
        </header>
        <div className="space-y-6">
          {parts.flatMap((p) => p ?? []).map(({ title, sources, problem }) => (
            <section key={title} aria-label={title}>
              <h2 className="editorial-display text-xl">{title}</h2>
              {problem ? (
                <p role="alert" className="mt-2 text-sm text-destructive">{problem}</p>
              ) : (
                <ConnectionList title={title} sources={sources} timeZone={timeZone} />
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
