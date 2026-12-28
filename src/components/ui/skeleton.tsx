import { cn } from "@/lib/utils";

/** About as high as a line of text, where symbols can stand in for the words. */
const LINE = /(^|\s)h-(3|3\.5|4|5)(\s|$)/;

/** Something that's still on its way. With symbol art, a line of text is a row of changing symbols (globals.css). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-md bg-muted", LINE.test(className ?? "") && "symbol-line", className)} {...props} />;
}
