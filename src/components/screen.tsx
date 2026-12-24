import NextLink from "next/link";
import { X } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { Scroller } from "@/components/scroller";
import { cn } from "@/lib/utils";

/** The scrolling, centred column every Home, Body and Money screen sits in. */
export function Screen({
  children,
  wide = false,
  loading = false,
  close,
}: {
  children: React.ReactNode;
  wide?: boolean;
  /** A skeleton: it waits a moment before it shows. */
  loading?: boolean;
  /** Open beside a list (see `Beside`): where closing it leads. */
  close?: string;
}) {
  return (
    <Scroller loading={loading} beside={close !== undefined} className="[font-family:var(--font-family-body)]">
      <div
        className={cn(
          "mx-auto flex flex-col gap-6 px-4 pb-24 pt-6 lg:pb-10",
          wide ? "max-w-4xl" : "max-w-xl",
        )}
      >
        {close === undefined ? (
          <BackLink />
        ) : (
          <NextLink
            href={close}
            scroll={false}
            className="-mb-3 -ml-2 inline-flex h-8 items-center gap-1.5 self-start rounded-md pl-1.5 pr-3 text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X aria-hidden className="h-4 w-4 shrink-0" />
            Close
          </NextLink>
        )}
        {children}
      </div>
    </Scroller>
  );
}
