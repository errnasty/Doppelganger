import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SendFeedback } from "./feedback-list";
import { Setting } from "./row";

export function FeedbackSetting() {
  return (
    <Setting id="feedback" wide>
      <SendFeedback />
      <Button variant="ghost" size="sm" className="self-start" asChild>
        <Link href="/settings/feedback">See what was sent</Link>
      </Button>
    </Setting>
  );
}
