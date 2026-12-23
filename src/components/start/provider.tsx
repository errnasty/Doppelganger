"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { closeHint } from "@/lib/start/actions";
import type { HintId } from "@/lib/start/state";

type Start = { on: boolean; closed: readonly string[]; close: (id: HintId) => void };
const StartContext = createContext<Start>({ on: false, closed: [], close: () => {} });

/** Knows which hints this account has closed, for every screen. */
export function StartProvider({ on, hints, children }: { on: boolean; hints: string[]; children: React.ReactNode }) {
  const [here, setHere] = useState<string[]>([]);
  const close = useCallback((id: HintId) => {
    setHere((all) => [...all, id]);
    // If this doesn't reach the server the hint shows once more, and that's all.
    void closeHint(id).catch(() => undefined);
  }, []);
  const value = useMemo(() => ({ on, closed: [...hints, ...here], close }), [on, hints, here, close]);
  return <StartContext value={value}>{children}</StartContext>;
}

/** Whether this hint still has something to say, and how to close it for good. */
export function useHint(id: HintId) {
  const { on, closed, close } = useContext(StartContext);
  return { shown: on && !closed.includes(id), close: () => close(id) };
}
