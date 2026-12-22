import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { PhoneSetup } from "@/modules/body/components/phone-setup";
import { Uploader } from "@/modules/body/components/uploader";
import type { loadAppleHealth } from "@/modules/body/queries";

/** Apple lets only apps on the phone read Health, so it comes as an export or from one of those. */
export function AppleHealthScreen({ hasGarmin, held, link, timezone }: Awaited<ReturnType<typeof loadAppleHealth>>) {
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Heading level={1}>Apple Health</Heading>
        <Text color="secondary">
          {hasGarmin
            ? "Fills in what Garmin doesn’t have. Where both have a day, Garmin’s figures are used."
            : "Sleep, heart rate, steps, weight and workouts from your iPhone or Apple Watch."}
        </Text>
      </div>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Bring in your history</Heading>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            <Text>On your iPhone, open Health and tap your picture at the top.</Text>
          </li>
          <li>
            <Text>Choose Export All Health Data. It can take several minutes.</Text>
          </li>
          <li>
            <Text>Save the .zip to Files, then choose it here.</Text>
          </li>
        </ol>
        <Uploader held={held} label="Apple Health export" description="Read on this device. Only what Body uses is sent." />
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Keep it up to date</Heading>
        <PhoneSetup link={link} timezone={timezone} />
      </section>
    </Screen>
  );
}
