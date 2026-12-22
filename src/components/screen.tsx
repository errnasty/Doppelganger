import { cn } from "@/lib/utils";

/** The scrolling, centred column every Home, Body and Money screen sits in. */
export function Screen({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="h-full overflow-y-auto [font-family:var(--font-family-body)]">
      <div
        className={cn(
          "mx-auto flex flex-col gap-6 px-4 pb-24 pt-6 lg:pb-10",
          wide ? "max-w-4xl" : "max-w-xl",
        )}
      >
        {children}
      </div>
    </div>
  );
}
