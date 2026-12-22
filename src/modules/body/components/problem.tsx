import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Activity } from "lucide-react";
import { Screen } from "@/components/screen";

/** Shown in place of a screen whose data couldn't be read. */
export function BodyProblem({ message }: { message: string }) {
  return (
    <Screen>
      <EmptyState
        headingLevel={1}
        title="Body isn't available"
        description={message}
        icon={<Activity className="h-8 w-8" />}
      />
    </Screen>
  );
}
