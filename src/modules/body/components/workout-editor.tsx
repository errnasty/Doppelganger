"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector, type SelectorOptionType } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { explainFailure } from "@/lib/problems/browser";
import { SaveButton } from "@/components/save-button";
import { useSave } from "@/components/use-save";
import { arrive } from "@/lib/ui/arrivals";
import { sayWithUndo } from "@/lib/ui/undo";
import type { Exercise, TodaySync, Workout } from "@/lib/vitals/types";
import { checkGarminForToday, deleteWorkout, restoreWorkout, saveWorkout } from "@/modules/body/actions";
import { dayLabel, fullDay } from "@/lib/days";
import { dropDraft, storing } from "@/lib/ui/drafts";
import { Resumed } from "@/components/resumed";
import { restForSets, restSaid } from "@/modules/body/lib/plan/rest";
import { keepWorkout, readWorkout, WORKOUT } from "@/modules/body/draft";
import { localToday } from "@/modules/body/format";
import {
  addSet,
  blockFor,
  fromBlocks,
  isComplete,
  isTimed,
  kilos,
  toBlocks,
  volumeOf,
  type Block,
  type SetRow,
} from "@/modules/body/sets";

/** A set as it's saved: without what the server works out about it. */
const plain = ({ category, exercise, reps, weight_kg, duration_s }: Workout["sets"][number]) => ({ category, exercise, reps, weight_kg, duration_s });

type IsoDate = NonNullable<DateInputProps["value"]>;

/**
 * Logs a workout. With a watch, a new one first asks Garmin for today's session
 * and fills itself in if it has synced; typing by hand works the whole time.
 */
export function WorkoutEditor({
  workout,
  exercises,
  hasWatch = false,
  logged = [],
  planned = [],
  rests = {},
}: {
  workout: Workout | null;
  /** Sets to begin a new workout with. */
  planned?: Workout["sets"];
  /** How long that plan rests between sets, by exercise. */
  rests?: Record<string, number>;
  exercises: Exercise[];
  hasWatch?: boolean;
  /** The latest sessions in the log, so one isn't typed in again. */
  logged?: { id: string; date: string; name: string }[];
}) {
  const [source, setSource] = useState(workout);
  const [blocks, setBlocks] = useState<Block[]>(() => toBlocks(workout?.sets ?? planned));
  const [date, setDate] = useState(workout?.date ?? "");
  const [minutes, setMinutes] = useState<number | null>(workout?.minutes ?? null);
  const [garmin, setGarmin] = useState<GarminCheck | "checking" | null>(
    hasWatch ? "checking" : null,
  );
  const { error, pending, saved, save, setError } = useSave();
  // Read when Garmin answers, which can be many seconds after typing began.
  const touched = useRef(false);
  const [resumed, setResumed] = useState(false);

  const already = workout || source ? undefined : logged.find((w) => w.date === date);

  function open(draft: Workout) {
    setSource(draft);
    setBlocks(toBlocks(draft.sets));
    setDate(draft.date);
    setMinutes(draft.minutes);
  }

  async function check() {
    setGarmin("checking");
    const result = await checkGarminForToday().catch((err) => ({
      ok: false as const,
      error: explainFailure("Checking Garmin", err),
    }));
    if (!result.ok) return setGarmin({ sync: null, draft: null, problem: result.error });
    if (result.data.draft && !touched.current && !planned.length) {
      open(result.data.draft);
      setGarmin(null);
    } else setGarmin(result.data);
  }

  const started = useRef(false);
  useEffect(() => {
    if (workout || started.current) return;
    started.current = true;
    // Set here, not during render: the server doesn't know the browser's day.
    const today = localToday();
    const draft = readWorkout(today);
    if (draft) {
      touched.current = true;
      setSource(draft.source);
      setBlocks(draft.blocks);
      setDate(draft.date);
      setMinutes(draft.minutes);
      setResumed(true);
    } else setDate(today);
    if (hasWatch) void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);

  useEffect(() => {
    if (workout || !touched.current) return;
    if (blocks.length) keepWorkout({ day: localToday(), source, blocks, date, minutes });
    else dropDraft(WORKOUT);
  }, [workout, source, blocks, date, minutes]);

  function startOver() {
    dropDraft(WORKOUT);
    touched.current = false;
    setResumed(false);
    setSource(null);
    setBlocks(toBlocks(planned));
    setDate(localToday());
    setMinutes(null);
    setError(null);
  }

  /** Once the workout is stored, or gone, there is nothing left to come back to. */
  async function thenForget<T extends { ok: boolean }>(work: Promise<T>): Promise<T> {
    const result = await (workout ? work : storing(WORKOUT, () => work));
    if (result.ok && !workout) dropDraft(WORKOUT);
    return result;
  }

  function edit(change: (blocks: Block[]) => Block[]) {
    touched.current = true;
    setError(null);
    setBlocks(change);
  }
  const editBlock = (key: number, change: (b: Block) => Block) =>
    edit((all) => all.map((b) => (b.key === key ? change(b) : b)));
  const editSet = (block: number, set: number, change: Partial<SetRow>) =>
    editBlock(block, (b) => ({
      ...b,
      sets: b.sets.map((s) => (s.key === set ? { ...s, ...change } : s)),
    }));
  const removeSet = (block: number, set: number) =>
    edit((all) =>
      all
        .map((b) => (b.key === block ? { ...b, sets: b.sets.filter((s) => s.key !== set) } : b))
        .filter((b) => b.sets.length > 0),
    );

  function submit() {
    if (!isComplete(blocks)) {
      setError(blocks.length ? "Every set needs its reps, or a time for a hold." : "Add an exercise first.");
      return;
    }
    save(
      () =>
        thenForget(
          saveWorkout(source?.id ?? null, {
            date,
            name: source?.name ?? null,
            minutes,
            sets: fromBlocks(blocks),
          }),
        ),
      ({ id }) => {
        if (workout) return `/body/gym/${workout.id}`;
        arrive(id);
        return "/body/gym";
      },
      { tick: true },
    );
  }

  function remove() {
    if (!source) return;
    const { id, date, name, minutes, sets } = source;
    // A watch's session is only put away. A typed one is gone, so it's saved again as it was.
    const undo = async () => {
      const result = source.from_garmin ? await restoreWorkout(id) : await saveWorkout(null, { date, name, minutes, sets: sets.map(plain) });
      return result.ok ? { ok: true as const, data: [result.data?.id ?? id] } : result;
    };
    save(
      () => thenForget(deleteWorkout(id)),
      () => {
        sayWithUndo("Workout deleted", undo);
        return "/body/gym";
      },
    );
  }

  const volume = volumeOf(blocks, exercises);
  return (
    <Screen>
      <div className="flex items-center justify-between gap-3">
        <Heading level={1}>{source ? source.name : "Log a workout"}</Heading>
        {source && (
          <IconButton
            label="Delete workout"
            variant="ghost"
            icon={<Trash2 className="h-4 w-4" />}
            isDisabled={pending}
            onClick={remove}
          />
        )}
      </div>

      {resumed && (
        <Resumed form={WORKOUT} what="These sets aren't saved yet." where="the gym log" onStartOver={startOver} />
      )}
      {garmin && (
        <GarminNotice
          state={garmin}
          onCheck={() => void check()}
          onUse={(draft) => {
            open(draft);
            setGarmin(null);
          }}
        />
      )}
      {planned.length > 0 && !source && !resumed && (
        <Text color="secondary">Filled in from your plan. Change what went differently, then save.</Text>
      )}
      {source?.from_garmin && !source.reviewed && (
        <Banner status="info" title="Filled in from your watch" description="Fix any weights, then save." />
      )}
      {source?.from_garmin ? (
        <Text color="secondary">
          {[dayLabel(source.date), source.minutes ? `${source.minutes} min` : null].filter(Boolean).join(" · ")}
        </Text>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
          <DateInput
            label="Date"
            width="100%"
            format={fullDay}
            value={(date || undefined) as IsoDate | undefined}
            onChange={(v) => v && setDate(v)}
            max={localToday() as IsoDate}
          />
          <NumberInput
            label="Length"
            isOptional
            units="min"
            hasClear
            isIntegerOnly
            min={1}
            max={1440}
            value={minutes}
            onChange={setMinutes}
          />
        </div>
      )}

      {already && (
        <Banner
          status="warning"
          title={`${already.name} is already logged on this day`}
          description="Adding the same session again would count it twice."
          endContent={<Button label="Open it" href={`/body/gym/${already.id}`} />}
        />
      )}

      {blocks.map((block) => (
        <Card key={block.key} padding={4}>
          <section aria-label={block.label} className="flex flex-col gap-3">
            <div className="flex flex-col">
              <Heading level={3} accessibilityLevel={2}>
                {block.label}
              </Heading>
              <Rest block={block} planned={rests[block.exercise ?? ""]} />
            </div>
            <div className="flex flex-col gap-2">
              {block.sets.map((set, i) => (
                <div key={set.key} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-center">
                    <Text color="secondary" hasTabularNumbers>
                      {i + 1}
                    </Text>
                  </span>
                  <div className="min-w-0 flex-1">
                    <NumberInput
                      label={`Set ${i + 1} weight`}
                      isLabelHidden
                      size="lg"
                      units="kg"
                      min={0}
                      max={1000}
                      step={2.5}
                      value={set.weight}
                      placeholder="0"
                      onChange={(weight) => editSet(block.key, set.key, { weight })}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    {isTimed(block) ? (
                      <NumberInput
                        label={`Set ${i + 1} seconds`}
                        isLabelHidden
                        size="lg"
                        units="sec"
                        isIntegerOnly
                        min={1}
                        max={86400}
                        value={set.seconds}
                        onChange={(seconds) => editSet(block.key, set.key, { seconds })}
                      />
                    ) : (
                      <NumberInput
                        label={`Set ${i + 1} reps`}
                        isLabelHidden
                        size="lg"
                        units="reps"
                        isIntegerOnly
                        min={1}
                        max={1000}
                        value={set.reps}
                        onChange={(reps) => editSet(block.key, set.key, { reps })}
                      />
                    )}
                  </div>
                  <IconButton
                    label={`Remove set ${i + 1}`}
                    variant="ghost"
                    icon={<X className="h-4 w-4" />}
                    onClick={() => removeSet(block.key, set.key)}
                  />
                </div>
              ))}
            </div>
            <div>
              <Button
                label="Add set"
                variant="ghost"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => editBlock(block.key, addSet)}
              />
            </div>
          </section>
        </Card>
      ))}

      <Selector
        label="Add an exercise"
        placeholder="Search exercises"
        hasSearch
        size="lg"
        value=""
        options={options(exercises)}
        onChange={(name) => {
          const exercise = exercises.find((e) => e.exercise === name);
          if (exercise) edit((all) => [...all, blockFor(exercise)]);
        }}
      />

      {volume > 0 && (
        <div className="flex items-baseline justify-between gap-3">
          <Text color="secondary">Total volume</Text>
          <Text type="large" hasTabularNumbers>
            {kilos(volume)}
          </Text>
        </div>
      )}
      {error && <Banner status="error" title={error} />}
      {/* Never disabled: a number field only commits when it loses focus. */}
      <SaveButton
        label="Save workout"
        variant="primary"
        size="lg"
        width="100%"
        pending={pending}
        saved={saved}
        onClick={submit}
      />
    </Screen>
  );
}

/** How long to rest between these sets: the plan's, or worked out from what's lifted. */
function Rest({ block, planned }: { block: Block; planned?: number }) {
  const rest = planned ?? restForSets(block.sets.map((s) => ({ category: block.category, exercise: block.exercise, reps: isTimed(block) ? null : s.reps, weight_kg: s.weight })));
  return rest && block.sets.length > 1 ? <Text color="secondary">{restSaid(rest)} rest between sets</Text> : null;
}

function options(exercises: Exercise[]): SelectorOptionType[] {
  const option = (e: Exercise) => ({ value: e.exercise, label: e.label });
  const mine = exercises.filter((e) => e.last_reps !== null).map(option);
  const rest = exercises.filter((e) => e.last_reps === null).map(option);
  return mine.length
    ? [
        { type: "section" as const, title: "Yours", options: mine },
        { type: "section" as const, title: "More", options: rest },
      ]
    : rest;
}

/** `problem` says why there is no answer at all. */
type GarminCheck = { sync: TodaySync | null; draft: Workout | null; problem?: string };

function GarminNotice({
  state,
  onCheck,
  onUse,
}: {
  state: "checking" | GarminCheck;
  onCheck: () => void;
  onUse: (draft: Workout) => void;
}) {
  if (state === "checking") {
    return (
      <div role="status">
        <Banner status="info" title="Checking Garmin for today's session…" description="You can start typing meanwhile." />
      </div>
    );
  }
  const { sync, draft, problem } = state;
  if (draft) {
    return (
      <Banner
        status="info"
        title="Garmin has today's session"
        description="Using it replaces what you've typed here."
        endContent={<Button label="Use it" onClick={() => onUse(draft)} />}
      />
    );
  }
  // No watch, or today's session is already in the log: nothing to say.
  if (sync?.state === "not_connected" || (sync && sync.sessions > 0)) return null;
  const wait = sync?.next_check_at ? Date.parse(sync.next_check_at) - Date.now() : 0;
  const failed = !sync || sync.state === "failed";
  return (
    <Banner
      status="info"
      title={problem ? "Garmin couldn't be checked" : failed ? "Garmin couldn't be reached" : "Your watch hasn't synced yet"}
      description={
        wait > 0
          ? `Log it by hand and the recording joins it later, or check again after ${new Date(
              sync!.next_check_at!,
            ).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`
          : [problem, "Log it by hand and the recording joins it later."].filter(Boolean).join(" ")
      }
      endContent={<Button label="Check again" onClick={onCheck} isDisabled={wait > 0} />}
    />
  );
}
