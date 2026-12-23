import { Skeleton } from "@/components/ui/skeleton";

/** Shown during navigation into /settings while settings load. Same shape as SettingsShell. */
export default function SettingsLoading() {
  return (
    <div data-skeleton className="h-full overflow-hidden">
      <div className="mx-auto max-w-6xl px-5 py-6 lg:px-10 lg:py-10">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Skeleton className="h-9 w-36" />
            <Skeleton className="mt-2 h-4 w-44" />
          </div>
          <Skeleton className="h-10 w-full sm:w-72" />
        </div>
        <div className="lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10">
          <div className="flex gap-2 overflow-hidden py-2 lg:flex-col lg:py-0">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-24 shrink-0" />
            ))}
          </div>
          <div className="mt-6 max-w-2xl space-y-8 lg:mt-0">
            <Skeleton className="h-8 w-40" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-6">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-9 w-40" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
