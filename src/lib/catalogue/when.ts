import { helsinkiDate } from "@/lib/format";
import { WINDOW_DAYS } from "./select";

/**
 * The time chips on the front page. Without one the page shows "soon": the next couple of
 * days, which keeps a phone page short; "all" is the whole two-week window.
 */
export const WHEN = ["soon", "today", "tomorrow", "weekend", "week", "all"] as const;
export type Range = (typeof WHEN)[number];
/** One day of the window, as the day strip links to it: "2026-12-29". */
export type DayKey = `${number}-${number}-${number}`;
export type When = Range | DayKey;
export const DEFAULT_WHEN = "soon" satisfies Range;

export function isDayKey(when: string): when is DayKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(when);
}

const DAY_MS = 86_400_000;

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Helsinki calendar dates a chip covers. The weekend is Friday to Sunday, or what's left
 * of it. "Soon" is today and tomorrow, but from Monday to Wednesday it runs to Sunday:
 * many stages are dark early in the week, and the weekend is what people plan for.
 */
export function whenDates(when: When, asOf: Date): Set<string> {
  if (isDayKey(when)) return new Set([when]);
  const today = helsinkiDate(asOf);
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => addDays(today, from + i));
  // getUTCDay of the Helsinki date at noon: 0 Sunday … 6 Saturday.
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const toSunday = (7 - weekday) % 7;
  if (when === "today") return new Set([today]);
  if (when === "tomorrow") return new Set([addDays(today, 1)]);
  if (when === "week") return new Set(range(0, 6));
  if (when === "all") return new Set(range(0, WINDOW_DAYS));
  if (when === "soon") return new Set(range(0, weekday >= 1 && weekday <= 3 ? toSunday : 1));
  return new Set(range(Math.max(0, toSunday - 2), toSunday));
}

/** Every Helsinki date in the two-week window, today first. */
export function windowDates(asOf: Date): string[] {
  return [...whenDates("all", asOf)];
}

/** The front page never opens with fewer shows than this while more are coming. */
export const MIN_SOON = 6;

/**
 * "Soon" for these performances: the usual days, and when they are thin (Christmas, a dark
 * Monday, a narrow filter) the days after them until there is something to show. On
 * 22 Dec 2026 the fixed range had four shows in all of Helsinki.
 */
export function soonDates(shows: Date[][], asOf: Date): Set<string> {
  const usual = whenDates("soon", asOf);
  // Different shows, not performances: one circus playing twice a day is still one choice.
  const found = new Set<Date[]>();
  const dates = new Set<string>();
  for (const date of windowDates(asOf)) {
    if (!usual.has(date) && found.size >= MIN_SOON) break;
    dates.add(date);
    for (const starts of shows) if (starts.some((startsAt) => helsinkiDate(startsAt) === date)) found.add(starts);
  }
  return dates;
}

/** The first of these performances on a covered date, or null. */
export function firstOn(performances: Date[], dates: Set<string>): Date | null {
  return performances.find((startsAt) => dates.has(helsinkiDate(startsAt))) ?? null;
}
