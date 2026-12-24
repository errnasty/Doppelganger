import { STATS, type StatRow } from "./stats";

export const [WIDTH, RADIUS] = [350, 128];
export const [CX, CY] = [WIDTH / 2, 176];
export const HEIGHT = CY + RADIUS + 6;
export const VIEW = `0 0 ${WIDTH} ${HEIGHT}`;
/** How strongly the shape is filled: the rings and the earlier outline show through. */
export const SHADE = 0.42;

export const angle = (i: number) => ((-90 + 120 * i) * Math.PI) / 180;
export const round = (n: number) => Math.round(n * 10) / 10;
export const at = (i: number, value: number) => [
  round(CX + ((value * RADIUS) / 100) * Math.cos(angle(i))),
  round(CY + ((value * RADIUS) / 100) * Math.sin(angle(i))),
];
export const points = (values: (number | null)[]) => values.map((v, i) => at(i, v ?? 0).join(",")).join(" ");

/** A stat's own part of the shape: from the middle to its point, and half-way along the sides to the other two. */
export function share(values: (number | null)[], i: number) {
  const own = at(i, values[i] ?? 0);
  const halfTo = (j: number) => {
    const other = at(j, values[j] ?? 0);
    return [round((own[0] + other[0]) / 2), round((own[1] + other[1]) / 2)];
  };
  return [[CX, CY], halfTo((i + 2) % 3), own, halfTo((i + 1) % 3)].map((p) => p.join(",")).join(" ");
}
export const colourOf = (id: StatRow["id"]) => STATS.find((s) => s.id === id)!.colour;
