import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { WhenBodyWakes } from "@/components/when-body-wakes";

/** Body before its server has answered anything: it sleeps while nobody uses the app. */
export function BodyWaking({ asked }: { asked: number }) {
  return (
    <Screen wide>
      <WhenBodyWakes asked={asked} />
      <div className="flex flex-col gap-1" role="status">
        <Heading level={1}>Body</Heading>
        <Text color="secondary">Waking up its server. This takes about ten seconds.</Text>
      </div>
      <Skeleton height={140} />
      <Skeleton height={220} />
    </Screen>
  );
}
