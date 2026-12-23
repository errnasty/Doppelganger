import { cn } from "@/lib/utils";
import { STATS, hasOutline, type StatRow } from "./stats";
import "./radar.css";

const [WIDTH, RADIUS] = [350, 128];
const [CX, CY] = [WIDTH / 2, 176];
const HEIGHT = CY + RADIUS + 6;
const VIEW = `0 0 ${WIDTH} ${HEIGHT}`;
/** The axes run a little past 100, to an arrow. */
const TIP = 113;
const SCALE = [20, 40, 60, 80, 100];
/** How strongly the shape is filled: the rings and the earlier outline show through. */
const SHADE = 0.42;

const angle = (i: number) => ((-90 + 120 * i) * Math.PI) / 180;
const round = (n: number) => Math.round(n * 10) / 10;
const at = (i: number, value: number) => [
  round(CX + ((value * RADIUS) / 100) * Math.cos(angle(i))),
  round(CY + ((value * RADIUS) / 100) * Math.sin(angle(i))),
];
const points = (values: (number | null)[]) => values.map((v, i) => at(i, v ?? 0).join(",")).join(" ");

/** An axis from the middle out, ending in an arrowhead. */
function axis(i: number) {
  const [x, y] = at(i, TIP);
  const barb = (turn: number) =>
    `M${round(x - 8 * Math.cos(angle(i) + turn))} ${round(y - 8 * Math.sin(angle(i) + turn))}L${x} ${y}`;
  return { line: `M${CX} ${CY}L${x} ${y}`, head: barb(0.55) + barb(-0.55) };
}

/** A stat's own part of the shape: from the middle to its point, and half-way along the sides to the other two. */
function share(values: (number | null)[], i: number) {
  const own = at(i, values[i] ?? 0);
  const halfTo = (j: number) => {
    const other = at(j, values[j] ?? 0);
    return [round((own[0] + other[0]) / 2), round((own[1] + other[1]) / 2)];
  };
  return [[CX, CY], halfTo((i + 2) % 3), own, halfTo((i + 1) % 3)].map((p) => p.join(",")).join(" ");
}
const colourOf = (id: StatRow["id"]) => STATS.find((s) => s.id === id)!.colour;

const said = (rows: StatRow[], pick: "value" | "before") =>
  rows
    .filter((r) => r[pick] !== null)
    .map((r) => `${STATS.find((s) => s.id === r.id)!.label} ${r[pick]}`)
    .join(", ");

/**
 * The double: three stats on one scale, and a dashed outline of an earlier day.
 * Each stat colours its part of the shape. One without a number has no dot and
 * leaves the shape at the middle. The
 * outline only joins what was known then, so it never claims a zero.
 */
export function Radar({ rows, then }: { rows: StatRow[]; then: string }) {
  const now = rows.map((r) => r.value);
  const was = rows.flatMap((r, i) => (r.before === null ? [] : [at(i, r.before)]));
  const label = [
    "Your double, on a scale of 0 to 100.",
    said(rows, "value") ? `Now: ${said(rows, "value")}.` : "No numbers yet.",
    ...(was.length ? [`On ${then}: ${said(rows, "before")}.`] : []),
  ].join(" ");
  return (
    <figure className="m-0 flex flex-col items-center gap-3">
      {/* Three drawings on top of each other. The shape has its own so that the
          browser can keep it growing smoothly while the app is still starting. */}
      <div role="img" aria-label={label} className="radar grid w-full max-w-[27rem] [&>svg]:[grid-area:1/1]">
        <svg viewBox={VIEW} className="h-auto w-full">
          {SCALE.map((v, i) => (
            <circle
              key={v}
              className="opening-ring"
              style={{ animationDelay: `${i * 45}ms` }}
              cx={CX}
              cy={CY}
              r={(RADIUS * v) / 100}
              fill="none"
              stroke="var(--color-border)"
            />
          ))}
          {rows.map((r, i) => {
            const { line, head } = axis(i);
            const [, y] = at(i, TIP);
            const place = [
              { x: CX, y: y - 9, textAnchor: "middle" as const },
              { x: WIDTH, y: y + 23, textAnchor: "end" as const },
              { x: 0, y: y + 23, textAnchor: "start" as const },
            ][i];
            return (
              <g key={r.id} fill="none" stroke="hsl(var(--muted-foreground) / 0.75)" strokeWidth={1.5} strokeLinecap="round">
                <path className="opening-axis" d={line} pathLength={1} />
                <path className="opening-fade" style={{ animationDelay: "420ms" }} d={head} />
                <text
                  {...place}
                  className="radar-name opening-fade"
                  style={{ animationDelay: "420ms" }}
                  fill="var(--color-text-primary)"
                  stroke="none"
                  fontWeight={600}
                >
                  {STATS.find((s) => s.id === r.id)!.label}
                </text>
              </g>
            );
          })}
          <g className="opening-fade" style={{ animationDelay: "560ms" }} stroke="hsl(var(--muted-foreground))" strokeWidth={1.75}>
            {was.length > 1 && (
              <polygon points={was.map((p) => p.join(",")).join(" ")} fill="none" strokeDasharray="5 5" strokeLinejoin="round" />
            )}
            {was.length < 3 && was.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={4} fill="var(--color-background-body)" />)}
          </g>
        </svg>
        <svg viewBox={VIEW} className="opening-shape h-auto w-full" style={{ transformOrigin: `50% ${(CY / HEIGHT) * 100}%` }}>
          {now.some((v) => v !== null) && (
            <>
              {rows.map((r, i) => (
                <polygon key={r.id} points={share(now, i)} fill={colourOf(r.id)} fillOpacity={SHADE} />
              ))}
              <polygon points={points(now)} fill="none" stroke="var(--color-accent)" strokeWidth={2.25} strokeLinejoin="round" />
            </>
          )}
          {rows.map((r, i) => {
            const [x, y] = at(i, r.value ?? 0);
            return r.value === null ? null : (
              <circle key={r.id} cx={x} cy={y} r={7} fill={colourOf(r.id)} stroke="var(--color-background-body)" strokeWidth={2} />
            );
          })}
        </svg>
        <svg
          viewBox={VIEW}
          className="opening-fade h-auto w-full"
          style={{ animationDelay: "300ms" }}
          fill="var(--color-text-primary)"
        >
          {SCALE.map((v) => (
            <g key={v}>
              <path d={`M${CX - 3} ${at(0, v)[1]}h6`} stroke="hsl(var(--muted-foreground) / 0.75)" strokeWidth={1.5} />
              <text
                className={cn("radar-scale", (v === 40 || v === 80) && "radar-between")}
                x={CX + 9}
                y={at(0, v)[1]}
                dominantBaseline="central"
                stroke="var(--color-background-body)"
                strokeWidth={3}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {v}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {/* On a phone the numbers beside the chart explain the outline (stats.tsx). */}
      {hasOutline(rows) && (
        <figcaption aria-hidden className="hidden flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground lg:flex">
          <span className="flex items-center gap-2">
            <svg width="20" height="12">
              {rows.map((r, i) => (
                <rect key={r.id} x={1 + i * 6} y="1" width="6" height="10" fill={colourOf(r.id)} fillOpacity={SHADE} />
              ))}
              <rect x="1" y="1" width="18" height="10" rx="1.5" fill="none" stroke="var(--color-accent)" strokeWidth={2} />
            </svg>
            Now
          </span>
          <span className="flex items-center gap-2">
            <svg width="24" height="4">
              <line x1="1" x2="23" y1="2" y2="2" stroke="hsl(var(--muted-foreground))" strokeWidth={1.75} strokeDasharray="5 5" />
            </svg>
            {then}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
