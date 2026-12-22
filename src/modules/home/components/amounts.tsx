"use client";

import { createContext, useContext, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { useSave } from "@/components/use-save";
import { saveShowAmounts } from "@/modules/home/actions";

// What was picked since the app opened. Home itself may be shown again from
// the copy Next keeps for a few minutes, which still holds the older choice.
let picked: boolean | null = null;

const Amounts = createContext({ shown: false, toggle: () => {} });

/** Hides or shows every money amount below it, together. */
export function AmountsProvider({ shown: saved, children }: { shown: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(() => picked ?? saved);
  const { save } = useSave();
  const toggle = () => {
    picked = !shown;
    setShown(!shown);
    save(() => saveShowAmounts(!shown));
  };
  return <Amounts.Provider value={{ shown, toggle }}>{children}</Amounts.Provider>;
}

export const useAmounts = () => useContext(Amounts);

/** An amount, or dots in its place. */
export function Amount({ children }: { children: string }) {
  const { shown } = useAmounts();
  if (shown) return <>{children}</>;
  return (
    <>
      <span aria-hidden>•••</span>
      <span className="sr-only">Hidden</span>
    </>
  );
}

export function AmountsToggle() {
  const { shown, toggle } = useAmounts();
  const Icon = shown ? EyeOff : Eye;
  return (
    <Button
      label={shown ? "Hide amounts" : "Show amounts"}
      variant="ghost"
      size="sm"
      className="-mr-3"
      icon={<Icon className="h-4 w-4" />}
      onClick={toggle}
    />
  );
}
