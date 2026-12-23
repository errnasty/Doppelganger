"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { parentOf } from "@/components/shell/nav";
import { cn } from "@/lib/utils";

/** Back to the screen this one belongs to, on a wide screen. On a phone the top bar has it. */
export function BackLink({ className = "-mb-3" }: { className?: string }) {
  const parent = parentOf(usePathname());
  if (!parent) return null;
  return (
    <Link
      href={parent.href}
      className={cn(
        "-ml-2 hidden h-8 items-center gap-1 self-start rounded-md pl-1 pr-3 text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-foreground lg:inline-flex",
        className,
      )}
    >
      <ChevronLeft aria-hidden className="h-4 w-4 shrink-0" />
      <span className="sr-only">Back to </span>
      {parent.label}
    </Link>
  );
}
