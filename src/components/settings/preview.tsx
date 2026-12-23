import { Star } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Meter } from "@/components/meter";
import { Button } from "@/components/ui/button";

/** A little of everything the appearance settings change, made of the app's own parts. */
export function LookPreview() {
  return (
    <figure aria-label="Preview" className="flex flex-col gap-3">
      <figcaption className="text-xs text-muted-foreground">Preview</figcaption>
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div>
            <p className="editorial-display text-xl">Half-marathon plan</p>
            <p className="mt-1 text-sm text-muted-foreground">Week 6 of 12, 31 km so far</p>
          </div>
          <Meter label="Example progress" value={62} colour="hsl(var(--brand))" />
          <ul className="divide-y divide-border text-sm">
            <li className="flex items-center justify-between py-2">
              Easy run <span className="text-xs text-success">Done</span>
            </li>
            <li className="flex items-center justify-between py-2">
              Long run <span className="text-xs text-warning">Tomorrow</span>
            </li>
            <li className="flex items-center justify-between py-2">
              Read about pacing <Star aria-hidden className="h-3.5 w-3.5 fill-star text-star" />
            </li>
          </ul>
          <div className="flex flex-wrap gap-2" inert>
            <Button size="sm" variant="brand">
              Start
            </Button>
            <Button size="sm" variant="outline">
              Later
            </Button>
          </div>
        </div>
      </Card>
    </figure>
  );
}

/** Text as it reads in an article. */
export function ReadingPreview() {
  return (
    <figure aria-label="Preview" className="flex flex-col gap-3">
      <figcaption className="text-xs text-muted-foreground">Preview</figcaption>
      <div className="reading-paper rounded-lg border border-border bg-background p-4">
        <div className="prose-reader">
          <p className="editorial-display text-xl">Why easy runs should feel easy</p>
          <p>
            Most of the distance in a good plan is slower than people expect. The heart grows stronger at a pace where you can still hold a
            conversation, and the legs are fresh for the days that matter.
          </p>
        </div>
      </div>
    </figure>
  );
}
