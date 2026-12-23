import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@astryxdesign/core/EmptyState";

/**
 * A screen or list with nothing in it yet. Every one of them says what will be
 * here, how it gets here, and has one button that does it. `more` is for a
 * second way, kept quieter than the first.
 */
export function Blank({
  icon: Icon,
  title,
  text,
  action,
  more,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: React.ReactNode;
  more?: React.ReactNode;
}) {
  return (
    <EmptyState
      icon={<Icon aria-hidden className="h-8 w-8 text-muted-foreground" />}
      title={title}
      description={text}
      headingLevel={2}
      className="mx-auto max-w-md text-balance [font-family:var(--app-font-ui)]"
      actions={
        action || more ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {action}
            {more}
          </div>
        ) : undefined
      }
    />
  );
}
