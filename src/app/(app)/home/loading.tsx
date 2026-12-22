import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Screen } from "@/components/screen";

export default function Loading() {
  return (
    <Screen loading>
      <Skeleton height={32} width={160} />
      <Skeleton height={180} />
      <Skeleton height={100} />
      <Skeleton height={100} />
    </Screen>
  );
}
