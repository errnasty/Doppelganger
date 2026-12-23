"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * State that outlives its screen: `useState`, kept for as long as the app is
 * open and shared by whoever uses the same name. Kept apart per person, so
 * signing in as someone else never shows it. Signing out drops it.
 */
const kept = new Map<string, unknown>();
const listeners = new Set<() => void>();
const nameOf = (owner: string, key: string) => `${owner}/${key}`;
const tell = () => listeners.forEach((l) => l());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const hasKept = (owner: string, key: string) => kept.has(nameOf(owner, key));
export const keptValue = (owner: string, key: string) => kept.get(nameOf(owner, key));

/** Sets several at once, without telling anyone: for before a screen first draws. */
export function keep(owner: string, values: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(values)) kept.set(nameOf(owner, key), value);
}

export function forgetKept(): void {
  kept.clear();
  tell();
}

/** `initial` must stay the same value between draws. */
export function useKept<T>(owner: string, key: string, initial: T): [T, (next: T | ((before: T) => T)) => void] {
  const name = nameOf(owner, key);
  const now = () => (kept.has(name) ? (kept.get(name) as T) : initial);
  const value = useSyncExternalStore(subscribe, now, () => initial);
  const set = useCallback(
    (next: T | ((before: T) => T)) => {
      const before = kept.has(name) ? (kept.get(name) as T) : initial;
      kept.set(name, typeof next === "function" ? (next as (before: T) => T)(before) : next);
      tell();
    },
    [name, initial],
  );
  return [value, set];
}
