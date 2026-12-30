import { describe } from "@/lib/problems/describe";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * What OpenRouter charges. It names its price in every reply, so the app adds
 * up real charges rather than guessing from a price list.
 */
export type Use = "ask" | "brief" | "other";
export type Charge = { cost: number; input: number; output: number };
type Job = { use: Use; cost: number; /** A question not counted yet. */ question: boolean };

const jobs = new AsyncLocalStorage<Job>();

/** Runs `work`, and files whatever it's charged under `use`. */
export const spendOn = <T>(use: Use, work: () => T, { question = false } = {}): T => jobs.run({ use, cost: 0, question }, work);

/** What the work around this was charged so far, in US dollars. */
export const spentSoFar = (): number => jobs.getStore()?.cost ?? 0;

/** The charge in a reply, or in one line of a streamed one. */
export function chargeIn(text: string): Charge | null {
  try {
    const { usage } = JSON.parse(text.replace(/^data:\s*/, ""));
    if (typeof usage?.cost !== "number") return null;
    return { cost: usage.cost, input: usage.prompt_tokens ?? 0, output: usage.completion_tokens ?? 0 };
  } catch {
    return null;
  }
}

async function keepCharge(use: Use, charge: Charge, question: boolean) {
  try {
    // Loaded late: the AI code is unit-tested without a database.
    const { addSpend } = await import("./spend-store");
    await addSpend(use, charge, question ? 1 : 0);
  } catch (err) {
    // An answer is worth more than its receipt.
    console.warn("[ai] a charge couldn't be written down:", describe(err).detail);
  }
}

/** `res`, writing down its charge as it goes by. Nothing is held up for it. */
export function billed(res: Response): Response {
  if (!res.ok || !res.body) return res;
  const job = jobs.getStore();
  const streamed = res.headers.get("content-type")?.includes("event-stream");
  const decoder = new TextDecoder();
  let text = "";
  let done = false;
  const look = (part: string) => {
    if (done || !part.includes('"usage"')) return;
    const charge = chargeIn(part);
    if (!charge) return;
    done = true;
    const question = job?.question ?? false;
    if (job) {
      job.cost += charge.cost;
      job.question = false;
    }
    void keepCharge(job?.use ?? "other", charge, question);
  };
  const reading = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) {
      text += decoder.decode(chunk, { stream: true });
      if (streamed) {
        const lines = text.split("\n");
        text = lines.pop()!;
        lines.forEach(look);
      }
      out.enqueue(chunk);
    },
    flush: () => look(text),
  });
  return new Response(res.body.pipeThrough(reading), res);
}
