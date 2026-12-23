/**
 * A value from 0 to 100 as a bar. It grows from the left the first time it is
 * shown and slides to a new value after that; only `transform` moves, so it
 * costs no layout.
 */
export function Meter({ label, value, colour, thick = false }: { label: string; value: number; colour: string; thick?: boolean }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={`${thick ? "h-2" : "h-1.5"} overflow-hidden rounded-full bg-foreground/10`}
    >
      <div
        className="h-full rounded-full transition-transform duration-500 ease-settle motion-safe:animate-meter"
        style={{ transform: `translateX(${value - 100}%)`, background: colour }}
      />
    </div>
  );
}
