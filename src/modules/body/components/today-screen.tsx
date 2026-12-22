import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { GarminConnect } from "@/modules/body/components/garmin-connect";
import { StatCard } from "@/modules/body/components/stat-card";
import { TimezoneSync } from "@/modules/body/components/timezone-sync";
import { dayLabel } from "@/lib/days";
import type { loadToday } from "@/modules/body/queries";

export function TodayScreen({ data }: { data: Awaited<ReturnType<typeof loadToday>> }) {
  const { garmin, today, stats, activities, settings } = data;
  const loading = garmin.connected && garmin.history && !garmin.history.done;
  return (
    <Screen wide>
      <TimezoneSync saved={settings.timezone} />
      <Heading level={1}>Body</Heading>

      {garmin.needs_login && (
        <GarminConnect awaitingCode={garmin.awaiting_mfa} again={Boolean(today.date)} />
      )}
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

      <div className="grid grid-cols-2 gap-3 md:gap-6">
        <StatCard name="strength" stat={stats.strength} />
        <StatCard name="stamina" stat={stats.stamina} />
      </div>

      <div className={today.score && today.date ? "grid gap-6 md:grid-cols-2 md:items-start" : "contents"}>
        {today.score && today.date && (
          <section className="flex flex-col gap-3">
            <Heading level={2}>Readiness</Heading>
            <Card padding={4}>
              <div className="flex flex-col gap-4">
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

        <section className="flex flex-col gap-3">
          <Heading level={2}>Last 7 days</Heading>
          {activities.length === 0 ? (
            <Text color="secondary">No activities yet this week.</Text>
          ) : (
            <Card padding={0}>
              <ul className="divide-y divide-border">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="flex min-w-0 flex-col">
                      <Text weight="semibold" maxLines={1}>
                        {a.name}
                      </Text>
                      <Text type="supporting" color="secondary">
                        {[dayLabel(a.date), a.avg_hr].filter(Boolean).join(" · ")}
                      </Text>
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <Text hasTabularNumbers>{a.distance ?? a.duration}</Text>
                      {a.distance && (
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {a.duration}
                        </Text>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </Screen>
  );
}
