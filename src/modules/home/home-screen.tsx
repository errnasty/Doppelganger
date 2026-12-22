import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import type { MindWeek } from "@/modules/mind";

const STATS = [
  { name: "Strength", source: "Fills in from your gym log", colour: "var(--color-stat-strength)" },
  { name: "Stamina", source: "Fills in from your Garmin data", colour: "var(--color-stat-stamina)" },
  { name: "Knowledge", source: "Fills in from reading and flashcards", colour: "var(--color-stat-knowledge)" },
];

/** The character sheet. Stats stay "calibrating" until there is data to score. */
export function HomeScreen({ name, mind }: { name: string | null; mind: MindWeek | null }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
        <Heading level={1}>{name ?? "Your double"}</Heading>

        <Card padding={4}>
          <div className="flex flex-col gap-5">
            {STATS.map((s) => (
              <div key={s.name} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: s.colour }}
                    />
                    <Text weight="semibold">{s.name}</Text>
                  </span>
                  <Text color="secondary">Calibrating</Text>
                </div>
                <ProgressBar label={`${s.name}: calibrating`} isLabelHidden value={0} />
                <Text type="supporting" color="secondary">
                  {s.source}
                </Text>
              </div>
            ))}
          </div>
        </Card>

        {mind && (
          <section className="flex flex-col gap-3">
            <Heading level={2}>Last 7 days</Heading>
            <Card padding={4}>
              <dl className="grid grid-cols-2 gap-4">
                <Figure label="Reading" value={formatMinutes(mind.readingMinutes)} />
                <Figure label="Cards reviewed" value={String(mind.cardsReviewed)} />
              </dl>
            </Card>
            {mind.cardsDue > 0 && (
              <Text>
                <Link href="/study?tab=review">
                  {mind.cardsDue === 1 ? "1 flashcard is due" : `${mind.cardsDue} flashcards are due`}
                </Link>
              </Text>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt>
        <Text color="secondary">{label}</Text>
      </dt>
      <dd>
        <Text type="large" hasTabularNumbers>
          {value}
        </Text>
      </dd>
    </div>
  );
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}
