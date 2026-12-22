import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { GarminConnect } from "@/modules/body/components/garmin-connect";
import { TimezoneSync } from "@/modules/body/components/timezone-sync";
import { Uploader } from "@/modules/body/components/uploader";
import type { loadUploads } from "@/modules/body/queries";

const STRAVA_HELP = "https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data";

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
        description="A Strava or Apple Health export (.zip), or FIT, GPX and TCX files from any app or watch."
      />

      <section className="flex flex-col gap-3">
        <Heading level={2}>From Strava</Heading>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            <Text>
              On a computer, sign in to strava.com and open Settings, then My Account. Under Download or Delete Your Account, choose Get
              Started.
            </Text>
          </li>
          <li>
            <Text>Choose Request Your Archive. That only makes a copy; leave the delete button alone.</Text>
          </li>
          <li>
            <Text>Strava emails a link within a few hours. Download the .zip and upload it here.</Text>
          </li>
        </ol>
        <Text color="secondary">
          For new activities later, upload the whole export again or just the new files. Nothing is added twice.{" "}
          <Link hasUnderline href={STRAVA_HELP} isExternalLink>
            Strava&apos;s instructions
          </Link>
        </Text>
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
