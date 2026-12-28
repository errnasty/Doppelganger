import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Something is on its way: a few changing symbols, or a turning ring without
 * symbol art (globals.css chooses). Its height sets the size of both. `wide` is
 * for one that stands by itself on an empty screen.
 */
export function Spinner({ className, wide = false }: { className?: string; wide?: boolean }) {
  return (
    <span aria-hidden data-wide={wide || undefined} className={cn("waiting h-4 w-4", className)}>
      <Loader2 className="h-full w-full animate-spin" />
    </span>
  );
}
