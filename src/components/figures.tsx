import { Text } from "@astryxdesign/core/Text";

export type FigureItem = { label: string; value: string; note?: string | null };

/** Labelled numbers in a grid: two across on a phone, more where there is room. */
export function Figures({ items }: { items: FigureItem[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,45%),1fr))] gap-x-4 gap-y-4">
      {items.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col">
          <dt>
            <Text color="secondary">{f.label}</Text>
          </dt>
          <dd className="flex flex-col">
            <Text type="large" hasTabularNumbers>
              {f.value}
            </Text>
            {f.note && (
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {f.note}
              </Text>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
