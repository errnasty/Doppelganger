/** "$1,234.50" for Singapore dollars, "US$1,234.50" for American ones. */
export function money(amount: number, currency: string, whole = false): string {
  try {
    return new Intl.NumberFormat("en-SG", {
      style: "currency",
      currency,
      ...(whole ? { maximumFractionDigits: 0 } : {}),
    })
      .format(amount)
      .replace("-", "−");
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** The amount alone, with the decimals its currency has: "12.40", or "1,200" yen. */
export const amountText = (amount: number, currency: string) =>
  money(amount, currency).replace(/[^\d.,−]/g, "");

export const signed = (amount: number, currency: string, whole = false) =>
  `${amount > 0 ? "+" : ""}${money(amount, currency, whole)}`;

/** One decimal, or two for a change too small to show in one. */
export const percent = (share: number) => {
  const digits = share !== 0 && Math.abs(share) < 0.0005 ? 2 : 1;
  const text = (Math.abs(share) * 100).toFixed(digits);
  return `${Number(text) === 0 ? "" : share > 0 ? "+" : "−"}${text}%`;
};

/** "2026-12" → "Dec 2026" */
export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** "2026-12" → "December" */
export const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

/** Endings typed as "1234, 5678". */
export const splitEndings = (text: string) => text.split(/[\s,]+/).filter(Boolean);

export const CURRENCIES = ["SGD", "USD", "EUR", "GBP", "MYR", "JPY", "AUD", "HKD", "IDR", "THB", "CNY", "INR", "KRW", "PHP", "CHF", "CAD", "NZD"];

export const KINDS = [
  { value: "cash", label: "Bank account or cash" },
  { value: "card", label: "Credit card" },
  { value: "investment", label: "Investment" },
  { value: "loan", label: "Loan" },
];

/** Cards and loans are typed as what is owed, and kept as a negative balance. */
export const isOwed = (kind: string) => kind === "card" || kind === "loan";
