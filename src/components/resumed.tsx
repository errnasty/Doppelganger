import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { maybeStored } from "@/lib/ui/drafts";

/**
 * Says that a form came back with what was typed last time, and offers a clean
 * one. `where` is where to look when the answer to its save never arrived.
 */
export function Resumed({ form, what, where, onStartOver }: { form: string; what: string; where: string; onStartOver: () => void }) {
  const unsure = maybeStored(form);
  return (
    <Banner
      status={unsure ? "warning" : "info"}
      title={unsure ? "This may already be saved" : "Picked up where you left off"}
      description={unsure ? `The connection dropped while it was saving. Look in ${where} before you save it again.` : what}
      endContent={<Button label="Start over" variant="ghost" onClick={onStartOver} />}
    />
  );
}
