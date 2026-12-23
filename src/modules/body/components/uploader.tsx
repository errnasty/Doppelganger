"use client";

import { useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { FileInput } from "@astryxdesign/core/FileInput";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { fullDay } from "@/lib/days";
import { explainFailure } from "@/lib/problems/browser";
import { finishUploads } from "@/modules/body/actions";
import { onlyNew, pick, type Health, type Outing } from "@/modules/body/lib/activity-files";

/** For a file that doesn't say which sport it is, as many don't. */
const SPORTS = [
  { value: "running", label: "Running" },
  { value: "cycling", label: "Cycling" },
  { value: "swimming", label: "Swimming" },
  { value: "strength_training", label: "Strength training" },
  { value: "walking", label: "Walking" },
  { value: "hiking", label: "Hiking" },
];
const AT_ONCE = 3;
/** This many failures of ours in a row mean the server is gone, not the file. */
const GIVE_UP = 3;

/** The most measurements to send at once. */
const PART = 400;

type Ready = { outings: Outing[]; health: Health | null; here: number; notes: string[] };
type Tally = { done: number; added: number; days: number; here: number; unread: { label: string; why: string }[] };
type State =
  | { step: "choose"; error?: string }
  | { step: "looking"; share?: number }
  | { step: "ready"; ready: Ready }
  | { step: "sending"; finishing: boolean; total: number; tally: Tally }
  | { step: "done"; total: number; tally: Tally; stopped: string | null };

/** Sends activities and health figures from files, a few at a time. What is already held is left out. */
export function Uploader({ held, label, description }: { held: number[]; label: string; description: string }) {
  const [state, setState] = useState<State>({ step: "choose" });
  const [sport, setSport] = useState("running");
  const stop = useRef(false);

  async function look(chosen: File | File[] | null) {
    const files = chosen ? [chosen].flat() : [];
    if (!files.length) return setState({ step: "choose" });
    setState({ step: "looking" });
    try {
      const { outings, health, ignored, problems } = await pick(files, (share) => setState({ step: "looking", share }));
      const fresh = onlyNew(outings, held);
      const notes = [...problems];
      if (ignored.length) notes.push(`Not an activity file: ${ignored.slice(0, 3).join(", ")}${ignored.length > 3 ? ` and ${ignored.length - 3} more` : ""}.`);
      if (!outings.length && !health) return setState({ step: "choose", error: notes.join(" ") });
      setState({ step: "ready", ready: { outings: fresh, health, here: outings.length - fresh.length, notes } });
    } catch (err) {
      setState({ step: "choose", error: explainFailure("Opening the file", err) });
    }
  }

  async function send({ outings, health, here }: Ready) {
    const parts = health ? inParts(health) : [];
    const total = outings.length + parts.length;
    const tally: Tally = { done: 0, added: 0, days: 0, here, unread: [] };
    const show = (finishing = false) => setState({ step: "sending", finishing, total, tally: { ...tally } });
    stop.current = false;
    show();
    // A phone that goes to sleep stops sending. Not every browser can be asked to stay up.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    let stopped: string | null = null;
    let faults = 0;
    for (const part of parts) {
      if (stop.current || stopped) break;
      let result = await sendHealth(part);
      if (!result.ok && !result.aboutTheFile && !result.final) result = await sendHealth(part);
      if (result.ok) {
        tally.days += part.days.length || part.nights.length;
        tally.done++;
        show();
      } else stopped = result.error;
    }
    const queue = [...outings];
    const worker = async () => {
      for (let next = queue.shift(); next && !stop.current && !stopped; next = queue.shift()) {
        const result = await sendOne(next, sport);
        if (result.ok) {
          faults = 0;
          if (result.data.state === "added") tally.added++;
          else tally.here++;
        } else if (result.aboutTheFile) tally.unread.push({ label: next.label, why: result.error });
        else if (++faults >= GIVE_UP || result.final) stopped = result.error;
        else {
          queue.push(next);
          await new Promise((resolve) => setTimeout(resolve, 1500 * faults));
          continue;
        }
        tally.done++;
        show();
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    if (stop.current) stopped ??= "You stopped it.";
    if (tally.added || tally.days) {
      show(true);
      const result = await finishUploads().catch((err) => ({ ok: false as const, error: explainFailure("Working out your fitness", err) }));
      // Not lost: the scheduled job works it out within a few hours.
      if (!result.ok) stopped = [stopped, result.error].filter(Boolean).join(" ");
    }
    void awake?.release().catch(() => {});
    setState({ step: "done", total, tally: { ...tally }, stopped });
  }

  if (state.step === "choose" || state.step === "looking") {
    return (
      <div className="flex flex-col gap-3">
        <FileInput
          label={label}
          description={description}
          mode="dropzone"
          isMultiple
          value={[]}
          onChange={(files) => void look(files)}
          isLoading={state.step === "looking"}
        />
        {state.step === "looking" && state.share !== undefined && (
          <ProgressBar label="Reading your export" value={Math.round(state.share * 100)} max={100} hasValueLabel />
        )}
        {state.step === "choose" && state.error && <Banner status="error" title={state.error} />}
      </div>
    );
  }

  if (state.step === "ready") {
    const { outings, health, here, notes } = state.ready;
    const something = outings.length > 0 || health !== null;
    const unsure = outings.some((o) => !o.type);
    return (
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Text weight="semibold">
              {outings.length ? `${count(outings.length, "activity", "activities")} to add` : health ? "No new activities" : "Nothing new here"}
            </Text>
            {health && <Text>{inWords(health)}</Text>}
            {here > 0 && <Text color="secondary">{count(here, "is", "are")} already in Body and won&apos;t be added twice.</Text>}
          </div>
          {notes.length > 0 && <Banner status="warning" title={notes.join(" ")} />}
          {unsure && (
            <Selector
              label="If a file doesn’t say which sport it is, count it as"
              options={SPORTS}
              value={sport}
              onChange={(v) => v && setSport(v)}
            />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            {something && (
              <Button label={health ? "Add to Body" : `Add ${count(outings.length, "activity", "activities")}`} variant="primary" onClick={() => void send(state.ready)} />
            )}
            <Button label="Choose something else" variant="ghost" onClick={() => setState({ step: "choose" })} />
          </div>
        </div>
      </Card>
    );
  }

  if (state.step === "sending") {
    const { total, tally, finishing } = state;
    return (
      <Card padding={4}>
        <div className="flex flex-col gap-4">
          <ProgressBar
            label={finishing ? "Working out your fitness" : "Adding to Body"}
            value={tally.done}
            max={total}
            isIndeterminate={finishing}
            hasValueLabel
            formatValueLabel={() => `${tally.done.toLocaleString("en-GB")} of ${total.toLocaleString("en-GB")}`}
          />
          <Text type="supporting" color="secondary">
            Keep this page open. If it closes, what was added is kept: choose the same file again to carry on.
          </Text>
          {!finishing && (
            <span>
              <Button label="Stop" onClick={() => (stop.current = true)} />
            </span>
          )}
        </div>
      </Card>
    );
  }

  const { tally, stopped, total } = state;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-4" role="status">
        <div className="flex flex-col gap-1">
          <Text weight="semibold">{done(tally)}</Text>
          {tally.here > 0 && <Text color="secondary">{count(tally.here, "activity was", "activities were")} already in Body.</Text>}
        </div>
        {stopped && (
          <Banner
            status="warning"
            title={stopped}
            description={tally.done < total ? `${total - tally.done} left. Choose the same file again to carry on.` : undefined}
          />
        )}
        {tally.unread.length > 0 && (
          <div className="flex flex-col gap-1">
            <Text weight="semibold">{count(tally.unread.length, "file", "files")} couldn&apos;t be read</Text>
            <ul className="flex flex-col gap-1">
              {tally.unread.slice(0, 5).map((u, i) => (
                <li key={i} className="min-w-0 break-words">
                  <Text type="supporting" color="secondary">
                    {u.label}: {u.why}
                  </Text>
                </li>
              ))}
              {tally.unread.length > 5 && (
                <li>
                  <Text type="supporting" color="secondary">
                    And {tally.unread.length - 5} more.
                  </Text>
                </li>
              )}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {tally.added > 0 && <Button label="See your activities" variant="primary" href="/body/activities" />}
          {!tally.added && tally.days > 0 && <Button label="Open Body" variant="primary" href="/body" />}
          <Button label="Upload more" variant={tally.added || tally.days ? "ghost" : "primary"} onClick={() => setState({ step: "choose" })} />
        </div>
      </div>
    </Card>
  );
}

function done({ added, days }: Tally): string {
  const what = [added && count(added, "activity", "activities"), days && "your health figures"].filter(Boolean);
  return what.length ? `Added ${what.join(" and ")}` : "Nothing was added";
}

/** "812 days of heart rate, steps and weight, and 640 nights of sleep, since 3 Mar 2023." */
function inWords({ days, nights }: Health): string {
  const NAMES = { resting_hr: "resting heart rate", hrv_ms: "heart rate variability", steps: "steps", weight_kg: "weight", body_fat_pct: "body fat", vo2max: "VO2 max" } as const;
  const kinds = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((k) => days.some((d) => d[k] !== undefined)).map((k) => NAMES[k]);
  const list = kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} and ${kinds.at(-1)}` : kinds[0];
  const parts = [days.length && `${count(days.length, "day", "days")} of ${list}`, nights.length && `${count(nights.length, "night", "nights")} of sleep`].filter(Boolean);
  const first = [days[0]?.date, nights[0]?.date].filter((d) => d !== undefined).sort()[0];
  return `${parts.join(", and ")}${first ? `, since ${fullDay(first)}` : ""}.`;
}

function inParts({ days, nights }: Health): Health[] {
  return Array.from({ length: Math.ceil(Math.max(days.length, nights.length) / PART) }, (_, i) => ({
    days: days.slice(i * PART, (i + 1) * PART),
    nights: nights.slice(i * PART, (i + 1) * PART),
  }));
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

type Sent<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; aboutTheFile: boolean; /** Trying again won't help. */ final: boolean };

async function post<T>(url: string, body: BodyInit, headers?: HeadersInit): Promise<Sent<T>> {
  try {
    const answer = await fetch(url, { method: "POST", body, headers });
    // Signed out, the request ends at the sign-in page.
    const signedOut = answer.redirected || answer.status === 401;
    const said = signedOut ? null : ((await answer.json().catch(() => null)) as (T & { error?: string }) | null);
    if (answer.ok && said) return { ok: true, data: said };
    return {
      ok: false,
      final: signedOut || answer.status === 403,
      aboutTheFile: answer.status === 422,
      error: signedOut ? "You’re signed out. Sign in, then choose the same file again." : (said?.error ?? "The server didn’t answer properly."),
    };
  } catch (err) {
    return { ok: false, final: false, aboutTheFile: false, error: explainFailure("Adding to Body", err) };
  }
}

const sendHealth = (part: Health) => post("/api/body/apple-health", JSON.stringify(part), { "Content-Type": "application/json" });

async function sendOne(outing: Outing, guess: string): Promise<Sent<{ state: "added" | "held" }>> {
  const { name, type, avg_hr, max_hr, calories } = outing;
  const say = { name, type, avg_hr, max_hr, calories, guess, ...(outing.open ? {} : { start: outing.start, seconds: outing.seconds, metres: outing.metres }) };
  const form = new FormData();
  for (const [key, value] of Object.entries(say)) if (value !== undefined) form.set(key, String(value));
  try {
    if (outing.open) form.set("file", await outing.open(), "activity");
  } catch (err) {
    return { ok: false, final: false, aboutTheFile: true, error: explainFailure("Opening it", err) };
  }
  return post("/api/body/uploads", form);
}
