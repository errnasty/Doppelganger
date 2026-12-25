import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Do, Guide, type GuideStep } from "@/components/guide";
import { Screen } from "@/components/screen";
import { PhoneSetup } from "@/modules/body/components/phone-setup";
import { Uploader } from "@/modules/body/components/uploader";
import type { loadAppleHealth } from "@/modules/body/queries";

const STEPS: GuideStep[] = [
  {
    title: "Ask Health for the file",
    body: (
      <Do>
        {[
          <>
            Open the <b>Health</b> app, the white one with a heart.
          </>,
          "Tap your picture or initials at the top right.",
          <>
            Scroll to the bottom and tap <b>Export All Health Data</b>, then <b>Export</b>.
          </>,
        ]}
      </Do>
    ),
  },
  {
    title: "Save it on your iPhone",
    body: (
      <Do>
        {[
          "Wait. It can take several minutes, so keep Health open.",
          <>
            When the sharing window opens, choose <b>Save to Files</b>, then <b>Save</b>.
          </>,
        ]}
      </Do>
    ),
  },
  {
    title: "Choose it here",
    body: (
      <Text>
        Come back to this page, tap the box below and pick the file called <b>export.zip</b>. You see what&apos;s in it before anything is added.
      </Text>
    ),
  },
];
const STUCK = [
  { problem: "The export never finishes", answer: "Restart your iPhone, plug it in, and try once more with Health left open." },
  { problem: "I can’t find the file", answer: "Open the Files app and look under Recents. The name starts with “export”." },
];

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

      <section className="flex flex-col gap-4">
        <Heading level={2}>Bring in your history</Heading>
        <Text color="secondary">Your iPhone puts everything Health knows into one file. You add that file here. It takes about 10 minutes.</Text>
        <Guide id="apple-export" label="Bringing in your history" on="iphone" steps={STEPS} stuck={STUCK} />
        <Uploader held={held} label="Apple Health export" description="A file called export.zip. It’s read on this device, and only what Body uses is sent." />
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>Keep it up to date</Heading>
        <PhoneSetup link={link} timezone={timezone} />
      </section>
    </Screen>
  );
}
