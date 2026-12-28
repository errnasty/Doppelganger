import type { Area } from "@/lib/about/areas";

/** A picture of the person's own figures under an answer. The app fills it in; the model only picks which. */
export type AnswerChart = {
  id: string;
  title: string;
  area: Area;
  /** Amounts by week or month, rather than readings by day. */
  bars: boolean;
  points: { day: string; value: number; name: string; tick: string; label: string }[];
};

export const CHARTS = {
  training: "body",
  readiness: "body",
  sleep: "body",
  resting_heart_rate: "body",
  hrv: "body",
  fitness: "body",
  vo2max: "body",
  weight: "body",
  steps: "body",
  practice: "skills",
  reading: "study",
  flashcards: "study",
  spending: "money",
  income: "money",
} as const satisfies Record<string, Area>;
export type ChartId = keyof typeof CHARTS;
export const CHART_IDS = Object.keys(CHARTS) as [ChartId, ...ChartId[]];
