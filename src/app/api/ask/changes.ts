import "server-only";
import { tool, type ToolSet } from "ai";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Change } from "@/lib/about/areas";
import { addDays, daysBetween, fullDay, isDay } from "@/lib/days";
import { db } from "@/lib/db";
import { isOnHome } from "@/lib/preferences/home";
import * as options from "@/lib/preferences/options";
import { DEFAULTS, HOME_SECTIONS, parseRecord, RANGES } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { vitals } from "@/lib/vitals/client";
import { garminStatusSchema, planningSchema } from "@/lib/vitals/types";
import { formatRaceTime, parseRaceTime, RACE_DISTANCES } from "@/modules/body/format";
import { matchExercise, words } from "@/modules/body/lib/plan/match";
import { PlanError, propose } from "@/modules/body/lib/plan/planner";
import { getPlan } from "@/modules/body/lib/plan/store";
import { amount, restOf, lasting, whenIs } from "@/modules/body/lib/plan/words";
import { loadBodySettings, loadExercises, loadWorkouts } from "@/modules/body/queries";
import { clock, duration } from "@/modules/home/format";
import { ACTIVITY_OPTIONS, activityLabel } from "@/modules/home/lib/activities";
import * as home from "@/modules/home/store";
import { fetchTasks } from "@/modules/mind/actions/tasks";
import { searchFeedsAction } from "@/modules/mind/actions/feeds";
import { directoryFlashcards } from "@/modules/mind/db/schema";
import { MESSAGES, RACES } from "@/modules/mind/lib/ai/ask/offer-schema";
import type { NewOffer } from "@/modules/mind/lib/ai/ask/offers";
import { SETTING_FIELDS, SETTING_NAMES, type SettingName } from "@/modules/mind/lib/ai/ask/setting-fields";
import type { Sink } from "@/modules/mind/lib/ai/ask/sink";
import { classify } from "@/modules/money/lib/filing";
import { money, monthName } from "@/modules/money/format";
import * as store from "@/modules/money/store";

type Context = {
  userId: string;
  today: string;
  sink: Sink;
  offer: (o: NewOffer) => string;
  /** Runs a look-up, and tells the model when it failed. */
  or: (what: string, work: () => Promise<string>) => Promise<string>;
};

const day = z.string().refine(isDay).describe("YYYY-MM-DD");
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const kg = (n: number) => `${Math.round(n * 10) / 10} kg`;

const SETTING_LABELS: Record<SettingName, string> = {
  light_or_dark: "Light or dark",
  palette: "Colours",
  tab_colours: "Tab colours",
  high_contrast: "High contrast",
  reduce_motion: "Reduce motion",
  symbol_art: "Symbol art",
  spacing: "Spacing",
  corners: "Corners",
  text_size: "Text size",
  reading_size: "Reading size",
  reading_font: "Reading font",
};
const CHOICES: Partial<Record<SettingName, { id: string; label: string }[]>> = {
  light_or_dark: options.MODE_CHOICES,
  palette: options.PALETTE_CHOICES,
  spacing: options.DENSITY_CHOICES,
  corners: options.CORNER_CHOICES,
  reading_font: options.READING_FONT_CHOICES,
};
const SIZES: Partial<Record<SettingName, { min: number; max: number; step: number }>> = { text_size: RANGES.textSize, reading_size: RANGES.readingSize };

/** What a setting would become, from the model's word for it: "dark", "on", "bigger", 115. Or the words it could have used. */
export function settingFrom(name: SettingName, wanted: string, now: unknown): { value: string | number | boolean; label: string } | { choose: string } {
  const given = wanted.trim().toLowerCase();
  const size = SIZES[name];
  if (size) {
    const step = given === "bigger" ? 10 : given === "smaller" ? -10 : null;
    const to = step === null ? Number(given.replace("%", "")) : Number(now) + step;
    if (!Number.isFinite(to) || given === "") return { choose: `bigger, smaller, or a percentage from ${size.min} to ${size.max}` };
    const value = Math.min(size.max, Math.max(size.min, Math.round(to / size.step) * size.step));
    return { value, label: `${value}%` };
  }
  const choices = CHOICES[name];
  if (choices) {
    const it = choices.find((c) => same(c.id, given) || same(c.label, given));
    return it ? { value: it.id, label: it.label } : { choose: choices.map((c) => c.label).join(", ") };
  }
  return given === "on" || given === "off" ? { value: given === "on", label: given } : { choose: "on or off" };
}
const nowLabel = (name: SettingName, now: unknown) => (SIZES[name] ? `${now}%` : typeof now === "boolean" ? (now ? "on" : "off") : (CHOICES[name]?.find((c) => c.id === now)?.label ?? String(now)));

const MESSAGE = {
  morning: { label: "Morning message", key: "morningMinutes", usual: 8 * 60 + 30 },
  evening: { label: "Evening reminder", key: "reminderMinutes", usual: 21 * 60 },
  after_training: { label: "Message after training", key: "trainingResult", usual: null },
  week: { label: "Message about your week", key: "weekMessage", usual: null },
} as const;

/**
 * Everything Ask can offer to change in the other tabs. As with the rest of its
 * offers, nothing here changes anything: each looks up what is there now, so the
 * card can say exactly what would become of it, and the tap does the rest
 * (apply/route.ts). Deleting payments, accounts or workouts, connections, sign-in
 * and who is let in are left out on purpose.
 *
 * What a tool answers is read by the model, so it never names an account, a
 * balance or a payment that's already there. Those only go on the card.
 */
export function changeTools({ userId, today, sink, offer, or }: Context, kinds: Change[]): ToolSet {
  const body: ToolSet = {
    offer_race: tool({
      description: "Offer to set or change the race they train for, or to remove it. Give only what they said: the rest stays as it is.",
      inputSchema: z.object({
        date: day.optional(),
        distance: z.enum(RACES).optional(),
        goal_time: z.string().max(10).optional().describe("H:MM:SS, or MM:SS under an hour"),
        remove: z.boolean().optional(),
      }),
      execute: ({ date, distance, goal_time, remove }) =>
        or("reading the race goal", async () => {
          const now = await loadBodySettings();
          const say = (d: string, s: number, on: string | null) => `${RACE_DISTANCES.find((r) => r.value === d)?.label} in ${formatRaceTime(s)}${on ? `, ${fullDay(on)}` : ""}`;
          const was = now.race_distance && now.race_target_s ? say(now.race_distance, now.race_target_s, now.race_date) : null;
          if (remove) return was ? offer({ action: "race", title: "Remove your race goal", detail: was, goal: null }) : "They have no race goal to remove.";
          const seconds = goal_time ? parseRaceTime(goal_time) : now.race_target_s;
          if (goal_time && !seconds) return "Give the goal time as H:MM:SS or MM:SS, between 10 minutes and 12 hours.";
          // Another distance needs another time.
          const other = distance && distance !== now.race_distance;
          const to = distance ?? now.race_distance;
          if (!to || !seconds || (other && !goal_time)) return `A race goal needs a distance (5 km, 10 km, half or full marathon) and a goal time.${was ? ` Now: ${was}.` : " They have none yet."} Ask for what's missing, in one short question.`;
          const on = date ?? now.race_date;
          if (date && (date < today || daysBetween(today, date) > 3 * 366)) return `That day is over or too far off. Today is ${fullDay(today)}.`;
          return offer({ action: "race", title: say(to, seconds, on), detail: was && `Now: ${was}`, goal: { distance: to, seconds, date: on } });
        }),
    }),
    offer_training: tool({
      description:
        "Offer to make or change their training plan: gym sessions, workouts at home and extra runs on the days of this week and the next, around Garmin's runs. For anything like planning a week, moving a session, making one for the time they have, or going easier after a bad night. It knows their figures and the safe limits, so pass on what they said and choose no exercises yourself.",
      inputSchema: z.object({ request: z.string().min(3).max(1500).describe("What they want, in their words, with any day, time or complaint they mentioned") }),
      execute: ({ request }) =>
        or("changing the training plan", async () => {
          const [planning, { connected }] = await Promise.all([
            vitals("/planning", { schema: planningSchema, timeoutMs: 30_000 }),
            vitals("/garmin/status", { schema: garminStatusSchema }),
          ]);
          const { sessions } = await getPlan(userId, planning.today);
          let found;
          try {
            found = await propose(userId, planning, { text: request, reason: "asked", anyDay: true });
          } catch (err) {
            if (err instanceof PlanError) return err.message;
            throw err;
          }
          const { answer, changes, limits } = found;
          const held = limits.length ? ` Limits kept to: ${limits.join(" ")}` : "";
          if (!changes.length) return `Nothing to change. ${answer}${held}`;
          const was = new Map(sessions.map((s) => [s.day, s]));
          const lines = changes.map(({ day: d, session }) => {
            const before = was.get(d);
            const what = session ? `${session.title}, ${lasting(session.minutes)}` : "Rest";
            const how = session?.exercises.length ? `\n${session.exercises.map((e) => [`${e.label} ${amount(e)}`, restOf(e)].filter(Boolean).join(", ")).join("\n")}` : "";
            return `${whenIs(d, planning.today)}: ${what}${before ? ` (was ${before.title}, ${lasting(before.minutes)})` : ""}${how}`;
          });
          const title = changes.length === 1 && changes[0].session ? `${changes[0].session.title}, ${whenIs(changes[0].day, planning.today).toLowerCase()}` : "Change your training plan";
          return `${offer({ action: "training", title, detail: [...lines, ...limits].join("\n\n").slice(0, 2000), changes, garmin: connected && changes.some((c) => c.session) })} The reason, to pass on in one or two sentences: ${answer}${held}`;
        }),
    }),
    offer_weight: tool({
      description: "Offer to record their body weight, in kg. Convert it if they gave pounds.",
      inputSchema: z.object({ kg: z.number().min(25).max(300) }),
      execute: ({ kg: weight }) =>
        or("reading their weight", async () => {
          const now = await loadBodySettings();
          if (now.bodyweight_source === "scale") return "Their scale reports their weight by itself, so it can't be typed in.";
          const to = Math.round(weight * 10) / 10;
          return offer({ action: "weight", title: kg(to), detail: now.bodyweight_kg ? `Now: ${kg(now.bodyweight_kg)}` : null, kg: to });
        }),
    }),
    offer_workout: tool({
      description: "Offer to log a gym session they describe, with its exercises. Only for sets and reps. Runs, rides and swims come from their watch or an uploaded file.",
      inputSchema: z.object({
        day: day.optional(),
        name: z.string().max(120).optional(),
        minutes: z.number().int().min(1).max(600).optional(),
        exercises: z
          .array(
            z.object({
              name: z.string().max(80).describe('Its full name, such as "Bench press" or "Back squat"'),
              sets: z.number().int().min(1).max(12),
              reps: z.number().int().min(1).max(200).optional(),
              weight_kg: z.number().min(0).max(1000).optional().describe("Of one dumbbell, for a pair. Leave it out for body weight."),
              seconds: z.number().int().min(1).max(7200).optional().describe("For a hold, such as a plank"),
            }),
          )
          .min(1)
          .max(15),
      }),
      execute: ({ day: on = today, name, minutes, exercises }) =>
        or("reading the exercises", async () => {
          if (on > today) return `That day hasn't come yet. Today is ${fullDay(today)}.`;
          if (exercises.some((e) => !e.reps && !e.seconds)) return "Each exercise needs its reps, or seconds for a hold. Ask for them.";
          const [all, { workouts }] = await Promise.all([loadExercises(), loadWorkouts()]);
          const found = exercises.map((e) => ({ ...e, is: matchExercise(all, e.name) }));
          const unknown = found.filter((e) => !e.is).map((e) => e.name);
          if (unknown.length) return `Not known by that name: ${unknown.join(", ")}. Use the closest of these, and say so, or ask: ${all.map((e) => e.label).join(", ")}.`;
          const lines = found.map((e) => `${e.is!.label}: ${e.sets} × ${e.reps ?? duration((e.seconds ?? 0) / 60)}${e.weight_kg ? ` at ${kg(e.weight_kg)}` : ""}`);
          const also = workouts.some((w) => w.date === on) ? ["You already have a gym session on this day. This adds another."] : [];
          return offer({
            action: "workout",
            title: `${name ?? "Workout"}, ${fullDay(on)}`,
            detail: [...lines, ...(minutes ? [duration(minutes)] : []), ...also].join("\n"),
            day: on,
            name: name ?? null,
            minutes: minutes ?? null,
            sets: found.flatMap((e) =>
              Array.from({ length: e.sets }, () => ({ category: e.is!.category, exercise: e.is!.exercise, reps: e.reps ?? null, weight_kg: e.weight_kg ?? null, duration_s: e.reps ? null : (e.seconds ?? null) })),
            ),
          });
        }),
    }),
  };

  const skills: ToolSet = {
    offer_skill: tool({
      description: `Offer to start tracking a skill. "activities" are the kinds from their watch that count towards it, if any: ${ACTIVITY_OPTIONS.map((a) => a.value).join(", ")}.`,
      inputSchema: z.object({ name: z.string().min(1).max(40), activities: z.array(z.enum(ACTIVITY_OPTIONS.map((a) => a.value) as [string, ...string[]])).max(5).optional() }),
      execute: ({ name, activities = [] }) =>
        or("reading their skills", async () => {
          const mine = await home.listSkills(userId);
          if (mine.some((s) => same(s.name, name))) return "They track that already.";
          if (mine.length >= home.MAX_SKILLS) return `${home.MAX_SKILLS} skills is the most at once. One has to be stopped on Home first.`;
          return offer({
            action: "skill",
            title: name,
            detail: activities.length ? `Counts ${activities.map(activityLabel).join(", ").toLowerCase()} from your watch.` : "You add its hours yourself, at the check-in or here.",
            name,
            activities,
          });
        }),
    }),
    offer_checkin: tool({
      description: "Offer to confirm a day's hours as they stand: the daily check-in. Use offer_practice first when hours are missing.",
      inputSchema: z.object({ day: day.optional() }),
      execute: ({ day: on = today }) =>
        or("reading the day", async () => {
          if (on > today || on < addDays(today, -home.EDITABLE_DAYS)) return `Only the last ${home.EDITABLE_DAYS} days can be confirmed. Today is ${fullDay(today)}.`;
          const [mine, done, hours] = await Promise.all([home.listSkills(userId), home.isConfirmed(userId, on), home.minutesBetween(userId, on, on)]);
          if (!mine.length) return "They track no skills yet, so there is nothing to confirm.";
          if (done) return "That day is confirmed already.";
          const lines = mine.flatMap((s) => (hours.get(s.id) ? `${s.name} ${duration(hours.get(s.id)!)}` : []));
          return offer({ action: "checkin", title: `Confirm ${fullDay(on)}`, detail: lines.join(", ") || "Nothing practised.", day: on });
        }),
    }),
    offer_message: tool({
      description: "Offer to turn a message to their phone on or off, or change when it comes: morning (readiness, plan and what's due), evening (a reminder to confirm the day's hours), after_training, or week (Sundays). There are no other reminders: for one about something else, offer a task.",
      inputSchema: z.object({ message: z.enum(MESSAGES), on: z.boolean(), time: z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/).optional().describe("HH:MM, only for morning and evening") }),
      execute: ({ message, on, time }) =>
        or("reading their messages", async () => {
          const { label, key, usual } = MESSAGE[message];
          const [now, device] = await Promise.all([home.getSettings(userId), home.hasDevice(userId)]);
          if (on && !device) return "Their phone has to allow messages first. Tell them to open Settings, then Notifications, on that phone and turn one on. After that you can change it here.";
          const was = now[key];
          if (!on) return was === null || was === false ? "That one is off already." : offer({ action: "message", title: `${label} off`, detail: null, message, on, minutes: null });
          const [h, m] = (time ?? "").split(":").map(Number);
          // Times go by the half hour, as in Settings.
          const minutes = usual === null ? null : time ? (Math.round((h * 60 + m) / 30) * 30) % 1440 : typeof was === "number" ? was : usual;
          if (was === (minutes ?? true)) return "It's set like that already.";
          return offer({ action: "message", title: minutes === null ? `${label} on` : `${label} at ${clock(minutes)}`, detail: typeof was === "number" ? `Now: ${clock(was)}` : null, message, on, minutes });
        }),
    }),
  };

  const cash: ToolSet = {
    offer_payment: tool({
      description: "Offer to add one payment they tell you about: money they spent, or money they got. It only writes it down; it moves no money.",
      inputSchema: z.object({
        amount: z.number().positive().max(1e9),
        currency: z.string().regex(/^[A-Z]{3}$/).optional().describe("Only if they named one, as SGD or USD"),
        place: z.string().min(1).max(120).describe("Who it was with, or what it was for"),
        got: z.boolean().optional().describe("True for money they received"),
        category: z.string().max(80).optional().describe("One of their categories, only if they named it. Otherwise the app picks."),
        day: day.optional(),
      }),
      execute: ({ amount, currency, place, got, category, day: on = today }) =>
        or("reading their categories", async () => {
          if (on > today) return `That day hasn't come yet. Today is ${fullDay(today)}.`;
          const account = await store.usualAccount(userId, today);
          if (!account) return "They have no account to add it to yet. One is added on the Money tab.";
          if (currency && currency !== account.currency) return `Their payments are kept in ${account.currency}. Ask what it came to in ${account.currency}.`;
          const cats = await store.listCategories(userId);
          const signed = Math.round(amount * 100) / (got ? 100 : -100);
          const named = category ? cats.find((c) => same(c.name, category)) : null;
          if (category && !named) return `They have no category called that. Leave it out, or use one of: ${cats.map((c) => c.name).join(", ")}.`;
          const categoryId = named?.id ?? (await classify(userId, place, signed)).categoryId;
          return offer({
            action: "payment",
            title: `${money(Math.abs(signed), account.currency)} ${got ? "from" : "to"} ${place}`,
            detail: [fullDay(on), cats.find((c) => c.id === categoryId)?.name ?? "No category yet", account.name].join(" · "),
            accountId: account.id,
            day: on,
            amount: signed,
            place,
            categoryId,
          });
        }),
    }),
    offer_budget: tool({
      description: "Offer to change what one category may cost: for this month, next month, or every month. Give either the new amount or how much to add or take off.",
      inputSchema: z.object({
        category: z.string().min(1).max(80),
        amount: z.number().min(0).max(1e9).optional().describe("The new budget"),
        change: z.number().min(-1e9).max(1e9).optional().describe("Added to what it is, or taken off when negative"),
        when: z.enum(["this_month", "next_month", "every_month"]).optional(),
      }),
      execute: ({ category, amount, change, when = "this_month" }) =>
        or("reading the budgets", async () => {
          const { rows, months, currency } = await store.loadBudgets(userId, today);
          if (!rows.length) return "They have no categories yet. They come with the first account, on the Money tab.";
          const row = rows.find((r) => same(r.name, category));
          if (!row) return `They have no spending category called that. They have: ${rows.map((r) => r.name).join(", ")}.`;
          // A month can only differ from a budget there is.
          const i = row.usual === null || when === "every_month" ? null : when === "next_month" ? 1 : 0;
          const now = row.usual === null ? null : Math.max(0, row.usual + (i === null ? 0 : row.changes[i]));
          if ((amount === undefined) === (change === undefined)) return "Give the new amount, or how much to add or take off, and not both.";
          if (amount === undefined && now === null) return "It has no budget to change. Ask how much it should be.";
          const limit = Math.max(0, Math.round((amount ?? now! + change!) * 100) / 100);
          if (limit === now) return "It is that already.";
          const month = i === null ? null : months[i];
          return offer({
            action: "budget",
            title: `${money(limit, currency)} for ${row.name}`,
            detail: [month ? `In ${monthName(month)} only` : "Every month", now === null ? "No budget yet" : `Now: ${money(now, currency)}`].join(" · "),
            categoryId: row.id,
            month,
            limit,
          });
        }),
    }),
    offer_savings_goal: tool({
      description: "Offer to add something to save up for.",
      inputSchema: z.object({ name: z.string().min(1).max(80), target: z.number().positive().max(1e9), due: day.optional(), saved: z.number().min(0).max(1e9).optional() }),
      execute: ({ name, target, due, saved = 0 }) =>
        or("reading their currency", async () => {
          if (due && due <= today) return `That day is over. Today is ${fullDay(today)}.`;
          const { currency } = await store.getSettings(userId);
          return offer({
            action: "saving",
            title: `${name}: ${money(target, currency)}`,
            detail: [due && `By ${fullDay(due)}`, saved ? `${money(saved, currency)} saved so far` : "Nothing saved yet"].filter(Boolean).join(" · "),
            name,
            target,
            due: due ?? null,
            saved,
          });
        }),
    }),
  };

  const study: ToolSet = {
    offer_finish_task: tool({
      description: "Offer to tick off one of their open tasks, by its words.",
      inputSchema: z.object({ task: z.string().min(2).max(300) }),
      execute: ({ task }) =>
        or("reading their tasks", async () => {
          const open = (await fetchTasks()).filter((t) => !t.done);
          const exact = open.filter((t) => same(t.text, task));
          const near = exact.length ? exact : open.filter((t) => words(task).every((w) => words(t.text).includes(w)));
          if (near.length === 1) return offer({ action: "finish", title: near[0].text, detail: `In ${near[0].itemTitle}`, taskId: near[0].id });
          const some = (near.length ? near : open).slice(0, 15).map((t) => t.text);
          return some.length ? `${near.length ? "More than one fits" : "No open task says that"}. Their open tasks: ${some.join("; ")}.` : "They have no open tasks.";
        }),
    }),
    offer_flashcards_from: tool({
      description: "Offer to make a set of flashcards from one library item, by its [n]. For a single card use offer_flashcard.",
      inputSchema: z.object({ source: z.number().int() }),
      execute: ({ source }) =>
        or("reading its flashcards", async () => {
          const it = sink.find(source);
          if (!it) return "There is no library item with that number. Search the library for it first.";
          const [has] = await db
            .select({ n: sql<number>`count(*)::int` })
            .from(directoryFlashcards)
            .where(and(eq(directoryFlashcards.userId, userId), eq(directoryFlashcards.itemId, it.directoryItemId)));
          return offer({ action: "cards", itemId: it.directoryItemId, itemTitle: it.title, replaces: has.n });
        }),
    }),
    offer_save_page: tool({
      description: "Offer to save a web page to their library, by an address they gave or one a web search found.",
      inputSchema: z.object({ url: z.string().url().max(2000) }),
      execute: async ({ url }) => (/^https?:\/\//i.test(url) ? offer({ action: "page", url }) : "Only web pages can be saved."),
    }),
    offer_follow_site: tool({
      description: "Offer to follow a site, so its new articles arrive in Feeds. Give its name or address.",
      inputSchema: z.object({ site: z.string().min(2).max(200) }),
      execute: ({ site }) =>
        or("looking for that site", async () => {
          const [found] = await searchFeedsAction(site);
          if (!found) return "Nothing to follow was found for that, or they follow it already. They can look under Find sites to follow, in Feeds.";
          return offer({ action: "follow", title: found.title.slice(0, 300) || site, detail: found.siteUrl ?? found.url, url: found.url });
        }),
    }),
  };

  const app: ToolSet = {
    offer_setting: tool({
      description: `Offer to change how the app looks. light_or_dark: Light, Dark or System. text_size and reading_size: "bigger", "smaller" or a percentage. tab_colours, high_contrast, reduce_motion and symbol_art: on or off. The others by name.`,
      inputSchema: z.object({ setting: z.enum(SETTING_NAMES), value: z.string().min(1).max(40) }),
      execute: ({ setting, value }) =>
        or("reading their settings", async () => {
          const prefs = await preferencesOf(userId);
          const [section, field] = SETTING_FIELDS[setting];
          const now = (prefs[section] as Record<string, unknown>)[field];
          const to = settingFrom(setting, value, now);
          if ("choose" in to) return `That isn't a choice for it. Use: ${to.choose}.`;
          if (to.value === now) return "It is that already.";
          return offer({ action: "setting", title: `${SETTING_LABELS[setting]}: ${to.label}`, detail: `Now: ${nowLabel(setting, now)}`, setting, value: to.value });
        }),
    }),
    offer_home_card: tool({
      description: `Offer to show or hide a part of Home: ${HOME_SECTIONS.map((s) => `${s} (${options.HOME_CHOICES[s].label})`).join(", ")}.`,
      inputSchema: z.object({ section: z.enum(HOME_SECTIONS), shown: z.boolean() }),
      execute: ({ section, shown }) =>
        or("reading their Home", async () => {
          if (isOnHome((await preferencesOf(userId)).home, section) === shown) return `It is ${shown ? "on" : "off"} Home already.`;
          const { label, about } = options.HOME_CHOICES[section];
          return offer({ action: "section", title: `${shown ? "Show" : "Hide"} ${label} on Home`, detail: about, section, shown });
        }),
    }),
  };

  const all: Record<Change, ToolSet> = { body, skills, money: cash, study, app };
  return Object.assign({}, ...kinds.map((k) => all[k]));
}

const preferencesOf = async (userId: string) => parseRecord((await getUserSettings(userId)).preferences)?.preferences ?? DEFAULTS;
