import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";

/** Beside a list, in place of something that isn't there any more. */
export function Gone({ close }: { close: string }) {
  return (
    <Screen close={close}>
      <Text color="secondary">This isn’t here any more.</Text>
    </Screen>
  );
}
