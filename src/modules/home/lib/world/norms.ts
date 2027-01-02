/**
 * What adults measure, from published studies. Every number here was read from
 * the source named above it; docs/world-rank.md lists them with links and says
 * what each one can't tell. What is estimated is in own-scales.ts.
 */
export type Sex = "male" | "female";

/**
 * VO2 max measured on a treadmill, by ten years of age from 20 to 79
 * (Kaminsky et al., 2015, the FRIEND registry).
 */
export const VO2MAX_AT = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95] as const;
export const VO2MAX: Record<Sex, readonly (readonly number[])[]> = {
  male: [
    [29.0, 32.1, 40.1, 48.0, 55.2, 61.8, 66.3],
    [27.2, 30.2, 35.9, 42.4, 49.2, 56.5, 59.8],
    [24.2, 26.8, 31.9, 37.8, 45.0, 52.1, 55.6],
    [20.9, 22.8, 27.1, 32.6, 39.7, 45.6, 50.7],
    [17.4, 19.8, 23.7, 28.2, 34.5, 40.3, 43.0],
    [16.3, 17.1, 20.4, 24.4, 30.4, 36.6, 39.7],
  ],
  female: [
    [21.7, 23.9, 30.5, 37.6, 44.7, 51.3, 56.0],
    [19.0, 20.9, 25.3, 30.2, 36.1, 41.4, 45.8],
    [17.0, 18.8, 22.1, 26.7, 32.4, 38.4, 41.7],
    [16.0, 17.3, 19.9, 23.4, 27.6, 32.0, 35.9],
    [13.4, 14.6, 17.2, 20.0, 23.8, 27.0, 29.4],
    [13.1, 13.6, 15.6, 18.3, 20.8, 23.1, 24.1],
  ],
};

/** 95% of 92,457 adults with a watch rest between these (Quer et al., 2020). */
export const RESTING_HR: Record<Sex, readonly [low: number, high: number]> = { male: [50, 80], female: [53, 82] };

/** Active minutes a week of 96,244 adults, by a sensor on the wrist: the middle half (UK Biobank, 2022). */
export const ACTIVE_MINUTES = { quarter: 60, half: 135, threeQuarters: 250 } as const;

/** Adults who train their muscles two days a week or more (Bennie et al., 2020: 280,605 adults in 28 countries). */
export const TRAINS_TWICE: Record<Sex, number> = { male: 0.198, female: 0.15 };

/**
 * The best lift in bodyweights of drug-tested lifters without equipment, worked
 * out from the public results of OpenPowerlifting (IPF, EPF, USAPL, JPA, KPF, CPU).
 * By age: to 35, to 49, to 59, to 69, and older.
 */
export const LIFTED_AT = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99] as const;
export const LIFT_AGES = [35, 49, 59, 69, Infinity] as const;
export type LiftKey = "squat" | "bench" | "deadlift";
export const LIFTED: Record<Sex, Record<LiftKey, readonly (readonly number[])[]>> = {
  male: {
    squat: [
      [1.6, 1.78, 2.05, 2.35, 2.66, 2.94, 3.12, 3.45],
      [1.36, 1.52, 1.8, 2.11, 2.44, 2.75, 2.96, 3.35],
      [1.15, 1.36, 1.65, 1.97, 2.27, 2.55, 2.72, 3.01],
      [1.0, 1.16, 1.44, 1.76, 2.08, 2.38, 2.57, 2.87],
      [0.7, 0.88, 1.11, 1.43, 1.74, 1.98, 2.19, 2.48],
    ],
    bench: [
      [1.05, 1.15, 1.33, 1.53, 1.74, 1.95, 2.09, 2.38],
      [0.97, 1.09, 1.28, 1.52, 1.75, 1.99, 2.16, 2.46],
      [0.95, 1.08, 1.26, 1.46, 1.69, 1.9, 2.01, 2.23],
      [0.84, 0.95, 1.12, 1.32, 1.54, 1.74, 1.86, 2.06],
      [0.65, 0.77, 0.94, 1.13, 1.32, 1.54, 1.64, 1.8],
    ],
    deadlift: [
      [1.83, 2.03, 2.34, 2.67, 3.02, 3.34, 3.54, 3.93],
      [1.54, 1.74, 2.05, 2.41, 2.77, 3.13, 3.37, 3.83],
      [1.43, 1.64, 1.92, 2.24, 2.61, 2.93, 3.16, 3.54],
      [1.34, 1.52, 1.76, 2.11, 2.47, 2.78, 2.99, 3.32],
      [1.11, 1.25, 1.53, 1.86, 2.2, 2.48, 2.66, 2.99],
    ],
  },
  female: {
    squat: [
      [1.09, 1.24, 1.49, 1.77, 2.07, 2.36, 2.54, 2.86],
      [0.89, 1.02, 1.25, 1.55, 1.87, 2.18, 2.37, 2.69],
      [0.77, 0.89, 1.12, 1.4, 1.69, 1.96, 2.11, 2.38],
      [0.63, 0.74, 0.97, 1.21, 1.53, 1.73, 1.86, 2.12],
      [0.45, 0.53, 0.75, 0.99, 1.22, 1.52, 1.71, 1.97],
    ],
    bench: [
      [0.59, 0.66, 0.8, 0.97, 1.17, 1.38, 1.53, 1.79],
      [0.54, 0.61, 0.73, 0.91, 1.1, 1.31, 1.45, 1.77],
      [0.52, 0.58, 0.69, 0.85, 1.05, 1.23, 1.34, 1.61],
      [0.45, 0.5, 0.6, 0.74, 0.91, 1.07, 1.17, 1.31],
      [0.39, 0.42, 0.5, 0.65, 0.79, 0.97, 1.04, 1.15],
    ],
    deadlift: [
      [1.31, 1.48, 1.75, 2.07, 2.42, 2.74, 2.94, 3.32],
      [1.15, 1.29, 1.56, 1.88, 2.24, 2.59, 2.83, 3.21],
      [1.05, 1.21, 1.46, 1.76, 2.09, 2.43, 2.6, 2.88],
      [0.99, 1.12, 1.35, 1.62, 1.95, 2.23, 2.38, 2.69],
      [0.83, 0.97, 1.15, 1.45, 1.77, 2.06, 2.24, 2.5],
    ],
  },
};

/**
 * Adults who read at least this many days a week. 59% weekly and 30% on most
 * days (GfK, 2017: 22,000 people in 17 countries); 16% on any one day (American
 * Time Use Survey, 2023), which stands for every day.
 */
export const READS_DAYS = [[0, 1], [1, 0.59], [4, 0.3], [7, 0.16]] as const;

/** Minutes read by those who did, on a day they did (American Time Use Survey, 2023). */
export const READING_MINUTES = { half: 60, average: 97 } as const;

/** Adults who finished at least this many books in a year, in any form (YouGov, 2025, United States). */
export const BOOKS_A_YEAR = [[1, 0.6], [5, 0.32], [10, 0.19], [20, 0.1], [50, 0.04]] as const;
