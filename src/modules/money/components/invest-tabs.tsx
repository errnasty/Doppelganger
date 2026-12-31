"use client";

import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { useKept } from "@/lib/ui/kept";

const TABS = [
  { id: "performance", label: "Performance" },
  { id: "holdings", label: "Holdings" },
  { id: "activity", label: "Activity" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** The three parts of Investments. All arrive together, so switching asks for nothing; the last one open is still open on the way back from a holding. */
export function InvestTabs({ owner, ...parts }: { owner: string } & Record<TabId, React.ReactNode>) {
  const [shown, setShown] = useKept<TabId>(owner, "invest-tab", "performance");
  return (
    <>
      <SegmentedControl label="Part of Investments" layout="fill" className="name-tabs" value={shown} onChange={(id) => setShown(id as TabId)}>
        {TABS.map((t) => (
          <SegmentedControlItem key={t.id} value={t.id} label={t.label} />
        ))}
      </SegmentedControl>
      <div key={shown} className="flex flex-col gap-8 motion-safe:animate-appear">
        {parts[shown]}
      </div>
    </>
  );
}
