import { BackLink } from "@/components/back-link";
import { FeedbackKey } from "@/components/settings/feedback-key";
import { FeedbackList, SendFeedback } from "@/components/settings/feedback-list";
import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { allReports, keyState, myReports } from "@/lib/feedback/store";

export const metadata = { title: "Feedback" };

export default async function FeedbackPage() {
  const { user, sampleOf } = await requireUser();
  const me = sampleOf ?? user.id;
  const owner = isOwner(user.email);
  const [reports, key] = await Promise.all([
    owner ? allReports().then((all) => all.map(({ userId, ...r }) => ({ ...r, mine: userId === me }))) : myReports(me).then((all) => all.map((r) => ({ ...r, mine: true }))),
    owner ? keyState(me) : null,
  ]);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 px-6 py-10">
        <header>
          <BackLink className="mb-3" />
          <h1 className="editorial-display m-0 text-2xl leading-8">Feedback</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {owner ? "What everyone reported or suggested, and what became of it." : "What you reported or suggested, and what became of it."}
          </p>
        </header>
        <SendFeedback />
        {reports.length ? <FeedbackList reports={reports} owner={owner} /> : <p className="text-sm text-muted-foreground">Nothing sent yet.</p>}
        {owner && <FeedbackKey state={key} />}
      </div>
    </div>
  );
}
