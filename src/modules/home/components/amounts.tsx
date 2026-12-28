"use client";

import { createContext, useContext, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Hideable } from "@/components/hideable";
import { useSave } from "@/components/use-save";
import { saveShowAmounts } from "@/modules/home/actions";
import { Settles } from "./opening";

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
    save(() => saveShowAmounts(!shown), undefined, { quiet: true });
  };
  return <Amounts.Provider value={{ shown, toggle }}>{children}</Amounts.Provider>;
}

export const useAmounts = () => useContext(Amounts);

/** An amount, or symbols in its place. With a `name` it rolls over when it has changed. */
export function Amount({ name, children }: { name?: string; children: string }) {
  const { shown } = useAmounts();
  const amount = (
    <Hideable shown={shown} name={name}>
      {children}
    </Hideable>
  );
  return shown ? <Settles text={children}>{amount}</Settles> : amount;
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
