import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Screen } from "@/components/screen";

export default function Loading() {
  return (
    <Screen wide loading>
      <Skeleton height={32} width={160} />
      <Skeleton height={140} />
      <Skeleton height={220} />
    </Screen>
  );
}
