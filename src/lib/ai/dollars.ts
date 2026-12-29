/** US dollars, or cents when it's less than one: an answer costs a small part of a cent. */
export function usd(amount: number): string {
  if (amount === 0 || amount >= 0.01) return `US$${amount.toFixed(2)}`;
  const cents = amount * 100;
  return cents < 0.001 ? "under 0.001 US cents" : `${Number(cents.toPrecision(2))} US cents`;
}
