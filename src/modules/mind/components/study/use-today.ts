"use client";

import { useSyncExternalStore } from "react";
import { localKey, utcKey } from "@/modules/mind/lib/study/calendar";

const never = () => () => {};

/**
 * Today as YYYY-MM-DD where the person is. The server doesn't know that, so
 * the first paint uses the UTC day on both sides and then corrects itself.
 * Reading the clock while rendering instead makes the two disagree.
 */
export function useToday(): string {
  return useSyncExternalStore(
    never,
    () => localKey(new Date()),
    () => utcKey(new Date()),
  );
}
