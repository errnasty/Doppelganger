"use client";

import { Hideable } from "@/components/hideable";
import { useShown } from "./shown";

/** What an account holds, for as long as net worth is on show. */
export function Balance({ name, children }: { name?: string; children: string }) {
  return (
    <Hideable shown={useShown().shown} name={name}>
      {children}
    </Hideable>
  );
}
