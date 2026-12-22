import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <Screen>
      <Heading level={1}>Nothing here</Heading>
      <Text>This page doesn&apos;t exist, or what it showed has been deleted.</Text>
      <Button label="Go to Home" variant="primary" href="/home" />
    </Screen>
  );
}
