import { Skeleton } from "@/components/ui/skeleton";

/** Shown while Ask loads: its heading, the example questions and the box to type in. */
export default function AskLoading() {
  return (
    <div data-skeleton className="flex h-full flex-col">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center gap-3 px-6 pt-24">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mb-4 h-14 w-full max-w-md" />
        <div className="grid w-full gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
      </div>
    </div>
  );
}
