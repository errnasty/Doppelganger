import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Screen } from "@/components/screen";

export default function Loading() {
  return (
    <Screen wide loading>
      <Skeleton height={32} width={160} />
      <Skeleton height={110} />
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton height={100} />
        <Skeleton height={100} />
      </div>
    </Screen>
  );
}
