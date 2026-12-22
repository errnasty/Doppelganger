import { Dumbbell } from "lucide-react";
import { EmptyState } from "@astryxdesign/core/EmptyState";

/** Placeholder until the Body tab is built. Hidden unless SHOW_UNFINISHED_TABS is on. */
export function BodyScreen() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState
        headingLevel={1}
        title="Body isn't ready yet"
        description="Your training, sleep and gym log will live here."
        icon={<Dumbbell className="h-8 w-8" />}
      />
    </div>
  );
}
