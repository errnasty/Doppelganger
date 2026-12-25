import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Do, Guide, type GuideStep } from "@/components/guide";
import { Screen } from "@/components/screen";
import { GarminConnect } from "@/modules/body/components/garmin-connect";
import { TimezoneSync } from "@/modules/body/components/timezone-sync";
import { Uploader } from "@/modules/body/components/uploader";
import type { loadUploads } from "@/modules/body/queries";

const STRAVA_HELP = "https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data";

const STRAVA: GuideStep[] = [
  {
    title: "Ask Strava for your activities",
    body: (
      <>
        <Do>
          {[
            "Open Strava’s settings with the button below, and sign in.",
            <>
              Under <b>My Account</b>, find <b>Download your account</b> and click <b>Get Started</b>.
            </>,
            <>
              Click <b>Request download</b>. That only makes a copy. The same page can also delete your account, so leave that part alone.
            </>,
          ]}
        </Do>
        <div>
          <Button label="Open Strava’s settings" variant="primary" href="https://www.strava.com/account" target="_blank" rel="noopener noreferrer" />
        </div>
      </>
    ),
  },
  {
    title: "Wait for Strava’s email",
    body: <Text>It can take a few hours. The email has a link: click it, and a file ending in .zip goes to your Downloads folder.</Text>,
  },
  {
    title: "Add the file at the top of this page",
    body: <Text>Choose the .zip as it is, without opening it. You see what&apos;s in it before anything is added.</Text>,
  },
];
const STUCK = [
  { problem: "My screen looks different", answer: <Link hasUnderline href={STRAVA_HELP} isExternalLink>Strava’s own instructions</Link> },
  { problem: "How do I add new activities later?", answer: "Do the same again whenever you like. Nothing is added twice." },
];

/** For people without a Garmin watch, and for history from before they had one. */
export function UploadScreen({ garmin, held, settings }: Awaited<ReturnType<typeof loadUploads>>) {
  return (
    <Screen>
      <TimezoneSync saved={settings.timezone} />
      <div className="flex flex-col gap-1">
        <Heading level={1}>Upload activities</Heading>
        <Text color="secondary">No Garmin needed. Runs, rides and gym sessions count towards Stamina and your skills.</Text>
      </div>

      <Uploader
        held={held}
        label="Activity files"
        description="The .zip from Strava or Apple Health, or files from another app or watch that end in .fit, .gpx or .tcx."
      />

      <section className="flex flex-col gap-3">
        <Heading level={2}>From Strava</Heading>
        <Guide id="strava" label="Bringing in Strava" on="computer" need="your Strava sign-in, and the email address it uses." steps={STRAVA} stuck={STUCK} />
      </section>

      <section className="flex flex-col gap-3">
        <Heading level={2}>From an iPhone or Apple Watch</Heading>
        <Text>Apple Health also has your sleep, heart rate, steps and weight.</Text>
        <span>
          <Button label="Set up Apple Health" href="/body/apple-health" />
        </span>
      </section>

      {garmin.needs_login && <GarminConnect awaitingCode={garmin.awaiting_mfa} again={Boolean(garmin.last_success_at)} />}
    </Screen>
  );
}
