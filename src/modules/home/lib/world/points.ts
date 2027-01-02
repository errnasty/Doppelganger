import { FURTHEST, within, zOfTop } from "./normal";

/**
 * Points are the rank on a scale of 100: the middle adult has 50 and one in two
 * thousand has 100. Both come from the same distance from the middle, so a
 * better rank never has fewer points.
 */
export const pointsAt = (z: number) => Math.round(50 + (50 * within(z)) / FURTHEST);
export const pointsOf = (share: number) => pointsAt(zOfTop(share));
