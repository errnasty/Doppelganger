import { linkPictures } from "@/lib/ui/link-pictures";
import { z } from "zod";
import { aiRefusal } from "@/lib/ai/allowance";
import { aiAvailable } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth";
import { Id } from "@/lib/ids";
import { fullDay } from "@/lib/days";
import type { Result } from "@/lib/problems/action";
import { failed } from "@/lib/problems/report";
import { todayFor } from "@/lib/profile/timezone";
import { saveBodySettings, saveWorkout } from "@/modules/body/actions";
import { addToGarminLater } from "@/modules/body";
import { putPlan } from "@/modules/body/plan-actions";
import { confirmDay, saveMessages, saveSkill } from "@/modules/home/actions";
import { addPractice, HomeError } from "@/modules/home/store";
import { settleOffer } from "@/modules/mind/actions/ask-threads";
import {
  autoTagItemAction,
  bulkMoveDirectoryItemsAction,
  createDirectoryFolderAction,
  createNoteAction,
  deleteDirectoryItemAction,
  saveUrlToDirectoryAction,
} from "@/modules/mind/actions/directory";
import { addFeedAction } from "@/modules/mind/actions/feeds";
import { createFlashcardAction, generateFlashcardsAction } from "@/modules/mind/actions/review";
import { keptOffer } from "@/modules/mind/lib/ai/ask/kept-offer";
import { offerSchema, type Offer } from "@/modules/mind/lib/ai/ask/offer-schema";
import { toggleTaskAction } from "@/modules/mind/actions/tasks";
import { addMemory, forgetMemory } from "@/modules/mind/lib/ai/memory";
import { saveStudyPlan } from "@/modules/mind/lib/ai/save-study-plan";
import { addTask, addToNote } from "@/modules/mind/lib/tasks/add";
import { changeBudget, saveGoal, saveTransaction, setBudgets } from "@/modules/money/actions";
import { money } from "@/modules/money/format";
import { listCategories } from "@/modules/money/store";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({ messageId: Id, offer: offerSchema });
type Applied = { ok: true; href?: string } | { ok: false; error: string };

const toItem = (id: string) => `/directory?item=${id}`;

/**
 * Does what someone tapped a card for (lib/ai/ask/offers). The only place an
 * offer turns into a change, and everything it calls checks again that what it
 * touches is theirs.
 */
export async function POST(req: Request) {
  let auth;
  try {
    auth = await requireUser();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const userId = auth.user.id;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "That offer can't be read any more. Ask again." }, { status: 400 });
  const { messageId, offer } = parsed.data;

  try {
    // Tapped again after the connection dropped: it's done already.
    const kept = await keptOffer(userId, messageId, offer.id);
    if (kept?.settled === "done") return Response.json({ ok: true, href: kept.href });
    const done = await apply(userId, offer);
    if (done.ok) await settleOffer({ messageId, offerId: offer.id, settled: "done", href: done.href });
    return Response.json(done);
  } catch (err) {
    if (err instanceof HomeError) return Response.json({ ok: false, error: err.message });
    return Response.json({ ok: false, error: await failed("Ask: doing what was offered", err, "Couldn't do that", userId) }, { status: 500 });
  }
}

/** An action's answer, with where to see what it saved. */
const to = (href: string, r: Result<unknown>): Applied => (r.ok ? { ok: true, href } : r);

async function apply(userId: string, o: Offer): Promise<Applied> {
  switch (o.action) {
    case "task": {
      const r = await addTask(userId, o);
      return r.ok ? { ok: true, href: toItem(r.itemId) } : r;
    }
    case "append": {
      const r = await addToNote(userId, o.itemId, o.text);
      return r.ok ? { ok: true, href: toItem(o.itemId) } : r;
    }
    case "note": {
      const r = await createNoteAction({ title: o.title, content: linkPictures(o.content) });
      return r.ok ? { ok: true, href: toItem(r.itemId) } : r;
    }
    case "card": {
      const r = await createFlashcardAction({ question: o.question, answer: o.answer });
      return r.ok ? { ok: true, href: "/study" } : r;
    }
    case "plan": {
      const refused = await aiRefusal(userId, "analyze", 20);
      if (refused) return { ok: false, error: refused };
      if (!aiAvailable()) return { ok: false, error: "No AI provider is set up." };
      const r = await saveStudyPlan(userId, { goal: o.goal, deadline: o.deadline, hours: o.hours, today: await todayFor(userId) });
      if (!r.ok) return r;
      // The plan is there already, whatever becomes of its cards.
      void generateFlashcardsAction(r.itemId).catch(() => {});
      return { ok: true, href: toItem(r.itemId) };
    }
    case "practice":
      await addPractice(userId, o.skillId, o.day, await todayFor(userId), o.minutes);
      return { ok: true, href: `/home/check-in?day=${o.day}` };
    case "remember": {
      const r = await addMemory(userId, o.fact);
      return r.ok ? { ok: true, href: "/settings?section=assistant" } : r;
    }
    case "forget":
      await forgetMemory(userId, o.factId);
      return { ok: true };
    case "move": {
      const r = await bulkMoveDirectoryItemsAction([o.itemId], o.folderId);
      return r.count ? { ok: true, href: toItem(o.itemId) } : { ok: false, error: "That item isn't in your library any more." };
    }
    case "folder": {
      const r = await createDirectoryFolderAction(o.name);
      return r.ok ? { ok: true, href: `/directory?folder=${r.folderId}` } : r;
    }
    case "tag": {
      const refused = await aiRefusal(userId, "analyze", 20);
      if (refused) return { ok: false, error: refused };
      const r = await autoTagItemAction(o.itemId);
      return r.ok ? { ok: true, href: toItem(o.itemId) } : r;
    }
    case "delete":
      await deleteDirectoryItemAction(o.itemId);
      return { ok: true };
    case "race":
      return to("/body", await saveBodySettings({ race_distance: o.goal?.distance ?? null, race_target_s: o.goal?.seconds ?? null, race_date: o.goal?.date ?? null }));
    case "training": {
      const r = await putPlan(o.changes);
      if (r.ok) addToGarminLater(userId, o.garmin ? o.changes.flatMap((c) => (c.session ? [c.day] : [])) : r.data.old);
      return to("/body/plan", r);
    }
    case "weight":
      return to("/body", await saveBodySettings({ bodyweight_kg: o.kg }));
    case "workout": {
      const r = await saveWorkout(null, { date: o.day, name: o.name, minutes: o.minutes, sets: o.sets });
      return to(r.ok ? `/body/gym/${r.data.id}` : "", r);
    }
    case "skill":
      return to("/home", await saveSkill(null, { name: o.name, sources: { activities: o.activities, tagIds: [] } }));
    case "checkin":
      return to(`/home/check-in?day=${o.day}`, await confirmDay(o.day, []));
    case "message": {
      const change = { morning: { morningMinutes: o.minutes }, evening: { reminderMinutes: o.minutes }, after_training: { trainingResult: o.on }, week: { weekMessage: o.on } }[o.message];
      return to("/settings?section=notifications", await saveMessages(change, null));
    }
    case "payment": {
      const r = await saveTransaction({}, { accountId: o.accountId, day: o.day, amount: o.amount, merchant: o.place, categoryId: o.categoryId, note: null }, false);
      if (r.ok && r.data.twin) {
        const { merchant, day, amount, currency } = r.data.twin;
        return { ok: false, error: `You already have ${money(Math.abs(amount), currency)}, ${merchant}, on ${fullDay(day)}. If this is another one, add it on the Money tab.` };
      }
      return to(r.ok ? `/money/transactions/${r.data.added}` : "", r);
    }
    case "budget": {
      const usual = (await listCategories(userId)).find((c) => c.id === o.categoryId)?.monthlyLimit ?? null;
      const r = o.month && usual !== null ? await changeBudget(o.categoryId, o.month, o.limit - usual) : await setBudgets([{ id: o.categoryId, usual: o.limit }]);
      return to("/money/budgets", r);
    }
    case "saving":
      return to("/money", await saveGoal(null, { name: o.name, target: o.target, due: o.due, accountId: null, saved: o.saved }));
    case "finish": {
      const r = await toggleTaskAction({ id: o.taskId, done: true });
      return r.ok ? { ok: true, href: "/study?tab=tasks" } : { ok: false, error: "That task isn't there any more." };
    }
    case "cards": {
      const r = await generateFlashcardsAction(o.itemId);
      return r.ok ? { ok: true, href: "/study" } : r;
    }
    case "page": {
      const r = await saveUrlToDirectoryAction(o.url);
      return r.ok ? { ok: true, href: toItem(r.itemId) } : r;
    }
    case "follow": {
      const r = await addFeedAction({ url: o.url });
      return r.ok ? { ok: true, href: `/feeds?feed=${r.feedId}` } : r;
    }
    // Changed by the browser, which keeps them (components/ask/change-setting.ts).
    case "setting":
      return { ok: true, href: `/settings?section=${o.setting.startsWith("reading") ? "reading" : "appearance"}` };
    case "section":
      return { ok: true, href: "/home" };
  }
}
