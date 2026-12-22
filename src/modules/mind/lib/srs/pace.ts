/** ~7s/card is a realistic reveal+grade pace; keeps the "about N min" honest. */
export const reviewMinutes = (cards: number) => Math.max(1, Math.round((cards * 7) / 60));
