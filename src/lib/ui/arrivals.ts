import { isStill, SETTLE } from "@/lib/ui/motion";

/** Rows on their way to a list, and until when they're worth pointing out. */
const coming = new Map<string, number>();
const WAIT_MS = 10_000;
/** Pages with a list on screen now. */
const lists = new Set<() => void>();

/** Something was just added: its row slides in and glows once when a list shows it, which one may already. */
export function arrive(...ids: string[]) {
  for (const id of ids) coming.set(id, Date.now() + WAIT_MS);
  lists.forEach((look) => look());
}

/** Looks out for new rows until it's called off. */
export function lookOut(): () => void {
  lists.add(welcome);
  return () => void lists.delete(welcome);
}

/** Welcomes what has come since. Rows say who they are with `data-row`. */
export function welcome() {
  for (const [id, until] of coming) {
    const row = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    if (!row && until > Date.now()) continue;
    coming.delete(id);
    if (row) letIn(row);
  }
}

function letIn(row: HTMLElement) {
  row.scrollIntoView({ block: "nearest" });
  if (isStill()) return;
  // After the page has slid in.
  const timing = { delay: 260, easing: SETTLE, fill: "backwards" as const };
  row.animate([{ height: "0", opacity: 0, overflow: "clip" }, { height: `${row.offsetHeight}px`, overflow: "clip" }], { ...timing, duration: 360 });
  const glow = document.createElement("span");
  glow.setAttribute("aria-hidden", "true");
  glow.className = "arrival-glow";
  row.append(glow);
  glow
    .animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { delay: 400, duration: 1500 })
    .finished.catch(() => {})
    .finally(() => glow.remove());
}
