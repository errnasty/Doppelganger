import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { Meter } from "@/components/meter";
import type { World } from "@/lib/vitals/types";
import type { Part } from "@/modules/home/lib/world/compare";
import { topShare } from "@/modules/home/lib/world/ranks";
import { missing, PARTS, say } from "@/modules/home/lib/world/words";

/** Every figure a stat is made of, what it is worth on its own and how much of the whole it decides. */
export function StatFigures({ part, body }: { part: Part; body: World | null }) {
  const lacking = part.points === null ? missing(part.id, body) : null;
  return (
    <>
      {lacking && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Text color="secondary">{lacking.text}</Text>
          {/* What it needs may be asked for on this very screen. */}
          {lacking.href !== `/body/stats/${part.id}` && <Button label={lacking.action} variant="secondary" href={lacking.href} />}
        </div>
      )}
      {part.measures.length > 0 && (
        <Card padding={4}>
          <ul className="flex flex-col gap-5">
            {part.measures.map((m) => {
              const { label, value, note } = say(m, body);
              const compared = m.share !== null && m.points !== undefined;
              const about = [
                note,
                compared ? `${topShare(m.share!)}${m.estimated ? ", estimated" : ""}` : "Not compared",
                part.points === null || !compared ? null : m.counts ? `${Math.round(m.counts * 100)}% of ${PARTS[part.id].name}` : "Counts once it raises your points",
              ];
              return (
                <li key={m.id} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <Text weight="semibold">{label}</Text>
                    <Text hasTabularNumbers className="shrink-0">{value}</Text>
                  </div>
                  {compared && <Meter label={`${label}: ${m.points} of 100`} value={m.points!} colour={PARTS[part.id].colour} />}
                  <Text type="supporting" color="secondary">{about.filter(Boolean).join(" · ")}</Text>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
