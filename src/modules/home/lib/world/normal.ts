/** The normal curve: how far from the middle someone is, against how many are ahead of them. */

/** Past this the studies have too few people to say more: one in two thousand. */
export const FURTHEST = 3.29;
export const within = (z: number) => Math.max(-FURTHEST, Math.min(FURTHEST, z));

/** The share of people below `z` (Abramowitz and Stegun, 26.2.17). */
export function below(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    Math.exp((-z * z) / 2) *
    0.3989422804014327 *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

/** The `z` that has this share of people below it. */
export function zAt(share: number): number {
  let [low, high] = [-FURTHEST, FURTHEST];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (below(middle) < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** The share of people at or ahead of `z`. */
export const ahead = (z: number) => 1 - below(within(z));
/** The `z` of someone with this share of people at or ahead of them. */
export const zOfTop = (share: number) => zAt(1 - share);

/** The share of the way from one point to the next, and past the last two in the same line. */
export function along(points: readonly (readonly [x: number, y: number])[], x: number): number {
  let i = points.findIndex(([at]) => at >= x);
  if (i < 1) i = i === 0 ? 1 : points.length - 1;
  const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}
