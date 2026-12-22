import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Screen } from "@/components/screen";

export default function Loading() {
  return (
    <Screen wide loading>
      <Skeleton height={32} width={160} />
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-2">
        <div className="flex flex-col items-center gap-6">
          <div className="aspect-square w-3/4 max-w-80 rounded-full border border-border" />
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
