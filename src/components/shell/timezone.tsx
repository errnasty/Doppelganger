"use client";

import { createContext, useContext } from "react";

const TimezoneContext = createContext("Asia/Singapore");

/** Where this person is, so the server and the browser write the same dates and times. */
export function TimezoneProvider({ value, children }: { value: string; children: React.ReactNode }) {
  return <TimezoneContext value={value}>{children}</TimezoneContext>;
}

export const useTimezone = () => useContext(TimezoneContext);
