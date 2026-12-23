// Money in on the left, what it became on the right: the nodes of the cash flow
// picture and where each one sits. Heights are in rem, so they grow with the text.

export type Sum = { id: string | null; amount: number };

export type FlowNode = {
  key: string;
  /**
   * `category` came in or went out under a category; `refund` is a spending
   * category that gave more back than it took; `before` is spending that this
   * period's income didn't cover; `left` is income that wasn't spent; `rest`
   * is the smaller categories together.
   */
  kind: "category" | "refund" | "before" | "left" | "rest";
  id: string | null;
  amount: number;
  /** How many categories are in it, for `rest`. */
  of?: number;
};
export type Flow = { ins: FlowNode[]; outs: FlowNode[] };

/** More than this and the small ones can't be told apart. */
const MOST = 8;
const EPSILON = 0.005;

/** Both sides add up to the same. Null when nothing moved. */
export function flowOf(moneyIn: (Sum & { refund: boolean })[], moneyOut: Sum[]): Flow | null {
  const total = (list: { amount: number }[]) => list.reduce((n, s) => n + s.amount, 0);
  const left = total(moneyIn) - total(moneyOut);
  const largest = [...moneyOut].sort((a, b) => b.amount - a.amount);
  const shown = largest.length > MOST ? largest.slice(0, MOST - 1) : largest;
  const rest = largest.slice(shown.length);

  const ins: FlowNode[] = [...moneyIn]
    .sort((a, b) => b.amount - a.amount)
    .map((s) => ({ key: `in-${s.id}`, kind: s.refund ? "refund" : "category", id: s.id, amount: s.amount }));
  const outs: FlowNode[] = shown.map((s) => ({ key: `out-${s.id}`, kind: "category", id: s.id, amount: s.amount }));
  if (rest.length) outs.push({ key: "rest", kind: "rest", id: null, amount: total(rest), of: rest.length });
  if (left > EPSILON) outs.push({ key: "left", kind: "left", id: null, amount: left });
  if (left < -EPSILON) ins.push({ key: "before", kind: "before", id: null, amount: -left });
  return ins.length && outs.length ? { ins, outs } : null;
}

/** A bar `height` tall at `top`, its label in a slot around it, and where its band meets the middle bar. */
export type Placed = FlowNode & { top: number; height: number; slot: number; slotHeight: number; meets: number; band: number };
export type FlowLayout = { height: number; middle: { top: number; height: number }; ins: Placed[]; outs: Placed[] };

const MIDDLE = 15;
const GAP = 0.375;
/** The thinnest bar that can still be seen. */
const THIN = 0.1875;

/** Every label gets room of its own, however little its bar needs. */
export function layoutFlow(flow: Flow, labels: { ins: number; outs: number }): FlowLayout {
  const total = flow.outs.reduce((n, o) => n + o.amount, 0);
  const column = (nodes: FlowNode[], label: number) => {
    let slot = 0;
    let meets = 0;
    const placed = nodes.map((node) => {
      const band = (node.amount / total) * MIDDLE;
      const height = Math.max(THIN, band);
      const slotHeight = Math.max(label, height);
      const at = { ...node, band, height, slot, slotHeight, top: slot + (slotHeight - height) / 2, meets };
      slot += slotHeight + GAP;
      meets += band;
      return at;
    });
    return { placed, height: slot - GAP };
  };
  const [ins, outs] = [column(flow.ins, labels.ins), column(flow.outs, labels.outs)];
  const height = Math.max(ins.height, outs.height, MIDDLE);
  const top = (height - MIDDLE) / 2;
  const centred = ({ placed, height: own }: typeof ins) => {
    const by = (height - own) / 2;
    return placed.map((p) => ({ ...p, top: p.top + by, slot: p.slot + by, meets: p.meets + top }));
  };
  return { height, middle: { top, height: MIDDLE }, ins: centred(ins), outs: centred(outs) };
}

/** A band from one bar to the next, `x` across and `y` down, as an SVG path. */
export function bandPath(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number): string {
  const mid = (x0 + x1) / 2;
  const n = (v: number) => v.toFixed(3);
  return `M${n(x0)} ${n(y0)}C${n(mid)} ${n(y0)} ${n(mid)} ${n(y1)} ${n(x1)} ${n(y1)}V${n(y1 + h1)}C${n(mid)} ${n(y1 + h1)} ${n(mid)} ${n(y0 + h0)} ${n(x0)} ${n(y0 + h0)}Z`;
}
