"use client";

import { Text } from "@astryxdesign/core/Text";
import { useSymbolArt } from "@/components/symbols/symbol-art";

const NUMBER = /-?\d+(?:\.\d+)?/g;

/** Where it went, north up. A shape only: no map is loaded, so no one else learns the place. */
export function RouteMap({ path, label }: { path: string; label: string }) {
  const at = path.match(NUMBER)?.map(Number) ?? [];
  const ends = [
    { x: at.at(-2), y: at.at(-1), fill: "var(--color-accent)" },
    { x: at[0], y: at[1], fill: "var(--color-background-card)" },
  ];
  return (
    <svg viewBox="-8 -8 396 316" role="img" aria-label={label} className="mx-auto block h-auto max-h-72 w-full md:h-[8.5rem]">
      <path
        d={path}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={3}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {ends.map((e, i) => (
        <circle key={i} cx={e.x} cy={e.y} r={6} fill={e.fill} stroke="var(--color-accent)" strokeWidth={3} />
      ))}
    </svg>
  );
}

/** How to read the route, whichever way it's drawn. */
export function RouteNote({ heart }: { heart: boolean }) {
  const symbols = useSymbolArt();
  return (
    <Text type="supporting" color="secondary">
      {symbols ? "North is up. It starts at S." : "North is up. It starts at the open circle."}
      {symbols && heart && " The denser it is, the higher your heart rate."}
    </Text>
  );
}
