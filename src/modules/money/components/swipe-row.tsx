import { Tag, Users } from "lucide-react";
import "./swipe-row.css";

const button = "flex w-[4.75rem] flex-col items-center justify-center gap-1 text-xs";

/**
 * A payment that slides left under a finger, to file it without opening it. The
 * browser does the sliding (swipe-row.css), and `SwipeList` around all of them
 * does the rest: a page has fifty, so each is only markup. With a mouse or a
 * keyboard it's a plain row: opening the payment does the same.
 */
export function SwipeRow({
  id,
  name,
  category,
  split,
  children,
}: {
  id: string;
  name: string;
  category: string | null;
  /** What a split needs to know. Nothing for money that came in. */
  split: { paid: number; currency: string; friendsPart: number | null } | null;
  children: React.ReactNode;
}) {
  return (
    <div className="swipe-row" data-payment={id} data-category={category ?? undefined} data-split={split ? JSON.stringify({ merchant: name, ...split }) : undefined}>
      <div className="swipe-face">{children}</div>
      <div className="swipe-actions" inert>
        {split && (
          <button type="button" data-file="split" aria-haspopup="dialog" className={`${button} bg-brand text-brand-foreground`}>
            <Users aria-hidden className="h-4 w-4" />
            Split
            <span className="sr-only">{name} with friends</span>
          </button>
        )}
        <button type="button" data-file="pick" aria-haspopup="menu" className={`${button} bg-muted text-foreground`}>
          <Tag aria-hidden className="h-4 w-4" />
          Category
          <span className="sr-only">for {name}</span>
        </button>
      </div>
    </div>
  );
}
