// Reading Money's addresses. A value that isn't what it should be is ignored.

import { isDay } from "@/lib/days";

export type Query = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const text = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
export const uuid = (v: string | string[] | undefined) => (UUID.test(text(v) ?? "") ? text(v) : undefined);
export const month = (v: string | string[] | undefined) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(text(v) ?? "") ? text(v) : undefined;
export const day = (v: string | string[] | undefined) => (isDay(text(v) ?? "") ? text(v) : undefined);
export const range = (v: string | string[] | undefined) => (v === "30" || v === "365" ? Number(v) : 90);
