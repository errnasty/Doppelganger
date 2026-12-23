"use client";

import { createContext, use, useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { applyLook, lookOf, resolveMode } from "./look";
import { DEFAULTS, type Mode, type Preferences, type PreferencesRecord, type SectionId } from "./schema";
import { attachAccount, readPreferences, readSync, setPreferences, subscribe, watchOutside } from "./store";

/** What the server drew the page with, so both sides agree on the first draw. */
const Served = createContext<Preferences>(DEFAULTS);

/** Around the whole app, signed in or not: keeps the page in step with the preferences. */
export function PreferencesRoot({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    applyLook(lookOf(readPreferences()));
    return watchOutside();
  }, []);
  return children;
}

/** Around the signed-in app: brings the account's record and this browser's together. */
export function AccountPreferences({
  userId,
  record,
  children,
}: {
  userId: string;
  record: PreferencesRecord | null;
  children: React.ReactNode;
}) {
  // Before the browser paints, so arriving from the sign-in page doesn't flash.
  useLayoutEffect(() => attachAccount(userId, record && { ...record }), [userId, record]);
  return <Served value={record?.preferences ?? DEFAULTS}>{children}</Served>;
}

/** One section of the preferences, live. */
export function usePreferences<S extends SectionId>(section: S): Preferences[S] {
  const served = use(Served);
  return useSyncExternalStore(
    subscribe,
    () => readPreferences()[section],
    () => served[section],
  );
}

export function useAllPreferences(): Preferences {
  const served = use(Served);
  return useSyncExternalStore(subscribe, readPreferences, () => served);
}

export const usePreferencesSync = () => useSyncExternalStore(subscribe, readSync, () => "saved" as const);

const resolvedNow = () => (typeof window === "undefined" ? undefined : resolveMode(readPreferences().appearance.mode));

/**
 * The light or dark the app is in, and how to change it.
 *
 * It's known from the first draw in the browser, where the server had
 * `undefined`. Anything drawn from it must allow for that, as with ThemeToggle.
 */
export function useTheme() {
  const [resolvedTheme, setResolved] = useState(resolvedNow);
  const { mode: theme } = usePreferences("appearance");
  useEffect(() => {
    setResolved(resolvedNow());
    return subscribe(() => setResolved(resolvedNow()));
  }, []);
  const setTheme = useCallback((mode: Mode) => setPreferences("appearance", { mode }), []);
  return { theme, resolvedTheme, setTheme };
}
