import { ShieldCheck } from "lucide-react";
import type { Message } from "@/modules/body/lib/plan/store";
import { lasting, whenIs } from "@/modules/body/lib/plan/words";

const OUTCOMES = { used: "Accepted", kept: "Declined", replaced: "Replaced" } as const;

/** What they wrote. */
export const Asked = ({ children }: { children: string }) => (
  <p data-asked className="max-w-[85%] scroll-mt-4 self-end whitespace-pre-line rounded-2xl rounded-br-md bg-brand/10 px-4 py-2.5 [overflow-wrap:anywhere]">
    <span className="sr-only">You: </span>
    {children}
  </p>
);

/** What the app held the AI back from. */
export const Limits = ({ limits }: { limits: string[] }) =>
  limits.length > 0 && (
    <ul aria-label="Safety limits" className="space-y-1.5">
      {limits.map((l) => (
        <li key={l} className="flex gap-2 text-sm text-muted-foreground">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          {l}
        </li>
      ))}
    </ul>
  );

/** One message of a conversation about the plan. A suggestion that was dealt with is told in short. */
export function Spoken({ message: { who, said, changes, limits, outcome }, today }: { message: Message; today: string }) {
  if (who === "you") return <Asked>{said}</Asked>;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="prose-article text-body leading-relaxed [overflow-wrap:anywhere]">
        <span className="sr-only">Plan: </span>
        {said}
      </p>
      {changes ? (
        <div className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2 text-sm">
          {outcome && <p className="text-muted-foreground">{OUTCOMES[outcome]}</p>}
          <ul className="flex flex-col gap-1">
            {changes.map(({ day, session }) => (
              <li key={day} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  {whenIs(day, today)}: {session?.title ?? "Rest"}
                </span>
                {session && <span className="shrink-0 tabular-nums text-muted-foreground">{lasting(session.minutes)}</span>}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Limits limits={limits} />
      )}
    </div>
  );
}
