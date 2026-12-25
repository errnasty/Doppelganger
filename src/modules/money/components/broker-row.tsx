import type { ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";

/** One broker in the list: its name, how it's doing, and what can be done. */
export function BrokerRow({ id, name, note, children }: { id: string; name: string; note: string; children: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-6 flex-col gap-3 p-4">
      <div className="flex flex-col">
        <Heading level={3}>{name}</Heading>
        <Text color="secondary">{note}</Text>
      </div>
      {children}
    </div>
  );
}

/** In the person's own time zone, on the server and in the browser alike. */
export const updated = (at: Date | null, timeZone: string) =>
  at
    ? `Updated ${at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone })}`
    : "Not updated yet";
