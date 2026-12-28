import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { WhenBodyWakes } from "@/components/when-body-wakes";
import { ActivityList } from "@/modules/body/components/activity-list";
import { WaysIn } from "@/modules/body/components/ways-in";
import { GarminConnect } from "@/modules/body/components/garmin-connect";
import { StatList } from "@/modules/body/components/stat-list";
import { TimezoneSync } from "@/modules/body/components/timezone-sync";
import { Trained } from "@/modules/body/components/trained";
import { TrainingPlan } from "@/modules/body/components/training-plan";
import { dayLabel } from "@/lib/days";
import { cn } from "@/lib/utils";
import { hasBodyData } from "@/lib/vitals/types";
import type { loadToday } from "@/modules/body/queries";

export function TodayScreen({ data }: { data: Awaited<ReturnType<typeof loadToday>> }) {
  const { garmin, today, stats, activities, settings, plan, trained } = data;
  // Garmin ended the session, as opposed to never having been signed in to.
  const again = Boolean(garmin.last_success_at ?? (today.date && !garmin.uploads && !garmin.apple_at));
  // Nothing has ever come in, so there is one thing to do here.
  const begin = garmin.needs_login && !again && !garmin.awaiting_mfa && !hasBodyData(garmin);
  // Rest days only say so on the day itself, when it matters.
  const ahead = plan?.workouts.filter((w) => !w.rest || w.date === plan.today) ?? [];
  const beats = parseFloat(today.headlines.find((h) => h.key === "resting_hr")?.value ?? "");
  const loading = garmin.connected && garmin.history && !garmin.history.done;
  return (
    <Screen wide>
      <TimezoneSync saved={settings.timezone} />
      {data.late && <WhenBodyWakes asked={Date.now()} />}
      <Heading level={1}>Body</Heading>

      {/* Someone who uses files or Apple Health instead has their answer already. */}
      {begin && <WaysIn />}
      {garmin.needs_login && (again || garmin.awaiting_mfa) && <GarminConnect awaitingCode={garmin.awaiting_mfa} again={again} />}
      {!garmin.needs_login && (garmin.trouble ?? today.sync_warning) && (
        <Banner status="warning" title={garmin.trouble ?? today.sync_warning} />
      )}
      {loading && (
        <Banner
          status="info"
          title="Your Garmin history is loading"
          description={garmin.history?.progress ? `${garmin.history.progress} done. Nothing to do here.` : undefined}
        />
      )}

      {/* One column on a phone, in this order. Two on a wide screen, each as tall as what's in it. */}
      <div className={begin ? "contents" : "grid gap-6 [&>*]:min-w-0 md:grid-cols-2 md:grid-rows-[auto_auto_1fr] md:items-start"}>
        <StatList stats={stats} />
        {trained && (
          <div className="md:col-start-2 md:row-span-2 md:row-start-1">
            <Trained trained={trained} />
          </div>
        )}
        <div className="flex flex-col gap-6 empty:hidden md:col-start-1 md:row-span-2 md:row-start-2">
          {today.score && today.date && (
            <section className="flex flex-col gap-3">
              <Heading level={2}>Readiness</Heading>
              <Card padding={4}>
                <div className="flex flex-col gap-4">
                  {/* It beats as often a minute as theirs did at rest, and is stronger the more rested they are. */}
                  {beats >= 25 && beats <= 150 && (
                    <SymbolArt
                      art={{ kind: "heart", rate: beats, rested: today.score.value / 100 }}
                      once={`heart-${today.date}`}
                      className="h-44"
                    />
                  )}
                  <div className="flex items-baseline gap-3">
                    <Text type="display-2" hasTabularNumbers>
                      {today.score.value}
                    </Text>
                    <Text color="secondary">
                      {today.score.caption} · {dayLabel(today.date)}
                    </Text>
                  </div>
                  {today.brief && <Text as="p">{today.brief.body}</Text>}
                  {today.headlines.length > 0 && (
                    <dl className="grid grid-cols-2 gap-4">
                      {today.headlines.map((h) => (
                        <div key={h.key} className="flex flex-col">
                          <dt>
                            <Text color="secondary">{h.label}</Text>
                          </dt>
                          <dd className="flex flex-col">
                            <Text type="large" hasTabularNumbers>
                              {h.value}
                            </Text>
                            {h.meta && (
                              <Text type="supporting" color="secondary">
                                {h.meta}
                              </Text>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </Card>
            </section>
          )}
          {ahead.length > 0 && <TrainingPlan plan={plan!} workouts={ahead} />}
        </div>

        {!begin && (
          <section className={cn("flex flex-col gap-3 md:col-start-2", trained ? "md:row-start-3" : "md:row-span-3 md:row-start-1")}>
            <div className="flex items-baseline justify-between gap-3">
              <Heading level={2}>Last 7 days</Heading>
              <Text className="flex gap-4">
                {garmin.apple_at ? (
                  <Link href="/body/apple-health">Apple Health</Link>
                ) : (
                  garmin.needs_login && garmin.uploads > 0 && <Link href="/body/activities/upload">Upload</Link>
                )}
                <Link href="/body/activities">All activities</Link>
              </Text>
            </div>
            {activities.length === 0 ? (
              <Text color="secondary">Nothing yet this week.</Text>
            ) : (
              <ActivityList activities={activities} />
            )}
          </section>
        )}
      </div>
    </Screen>
  );
}
