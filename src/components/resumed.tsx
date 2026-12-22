import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";

/** Says that a form came back with what was typed last time, and offers a clean one. */
export function Resumed({ what, onStartOver }: { what: string; onStartOver: () => void }) {
  return (
    <Banner
      status="info"
      title="Picked up where you left off"
      description={what}
      endContent={<Button label="Start over" variant="ghost" onClick={onStartOver} />}
    />
  );
}
