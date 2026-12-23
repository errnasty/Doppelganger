import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Screen } from "@/components/screen";

export default function Loading() {
  return (
    <Screen wide loading>
      <Skeleton height={32} width={160} />
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-2">
        <div className="grid grid-cols-[minmax(0,8fr)_minmax(0,5fr)] items-center gap-4 max-lg:mx-auto max-lg:w-full max-lg:max-w-md lg:flex lg:flex-col lg:gap-6">
          <div className="aspect-square w-full max-w-80 rounded-full border border-border lg:w-3/4" />
          <Skeleton height={72} />
        </div>
        <div className="flex flex-col gap-8">
          <Skeleton height={100} />
          <Skeleton height={170} />
        </div>
      </div>
    </Screen>
  );
}
