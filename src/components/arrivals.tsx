"use client";

import { useEffect } from "react";
import { lookOut, welcome } from "@/lib/ui/arrivals";

/** Lets rows newly added to the list that `drawn` is slide in. */
export function useArrivals(drawn: unknown) {
  useEffect(lookOut, []);
  useEffect(welcome, [drawn]);
}

/** The same for a list the server draws: `rows` is what's in it. */
export function Arrivals({ rows }: { rows: string }) {
  useArrivals(rows);
  return null;
}
