import { Wallet } from "lucide-react";
import { EmptyState } from "@astryxdesign/core/EmptyState";

/** Placeholder until the Money tab is built. Hidden unless SHOW_UNFINISHED_TABS is on. */
export function MoneyScreen() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState
        headingLevel={1}
        title="Money isn't ready yet"
        description="Your spending, net worth and investments will live here."
        icon={<Wallet className="h-8 w-8" />}
      />
    </div>
  );
}
