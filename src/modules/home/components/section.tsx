import type { LucideIcon } from "lucide-react";
import { Heading } from "@astryxdesign/core/Heading";
import type { TabId } from "@/components/shell/nav";

/**
 * A part of Home. Its icon, heading and the line on its box hint at the tab
 * it's about, so that one part can be told from the next (preferences.css).
 */
export function Section({
  title,
  tab,
  icon: Icon,
  aside,
  children,
}: {
  title: string;
  tab: TabId;
  icon: LucideIcon;
  /** Beside the heading: when it's from, or where there is more. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section data-tab={tab} className="home-section flex flex-col gap-3">
      {/* A long title wraps before what is beside it is cut. */}
      <div className="flex min-h-8 items-center justify-between gap-3 [&>:last-child:not(:first-child)]:shrink-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="home-section-icon tinted-badge grid h-7 w-7 shrink-0 place-items-center rounded-md">
            <Icon className="h-4 w-4" />
          </span>
          <Heading level={2} className="home-section-title">
            {title}
          </Heading>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
