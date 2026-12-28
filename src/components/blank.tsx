import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SymbolArt } from "@/components/symbols/symbol-art";
import type { EmptyArt } from "@/components/symbols/pictures";

/**
 * A screen or list with nothing in it yet. Every one of them says what will be
 * here, how it gets here, and has one button that does it. `more` is for a
 * second way, kept quieter than the first. `art` is the picture above it, one
 * for each tab, or the icon with symbol art off.
 */
export function Blank({
  art,
  icon: Icon,
  title,
  text,
  action,
  more,
}: {
  art: EmptyArt;
  icon: LucideIcon;
  title: string;
  text: string;
  action?: React.ReactNode;
  more?: React.ReactNode;
}) {
  return (
    <EmptyState
      icon={
        <SymbolArt art={{ kind: "empty", art }} once={`empty-${art}`} className="h-44 min-w-60 max-w-72">
          <Icon aria-hidden className="h-8 w-8 text-muted-foreground" />
        </SymbolArt>
      }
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
