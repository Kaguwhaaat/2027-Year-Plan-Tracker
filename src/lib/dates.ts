import { addDays as add, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";
import type { ISODate } from "./types";

/** Date-only values are plain strings. They are parsed as local calendar days, so no timezone can shift them. */
export const iso = (d: Date): ISODate => format(d, "yyyy-MM-dd");
export const addDays = (d: ISODate, n: number): ISODate => iso(add(parseISO(d), n));
export const daysBetween = (from: ISODate, to: ISODate) => differenceInCalendarDays(parseISO(to), parseISO(from));
export const weekday = (d: ISODate) => parseISO(d).getDay();
export const fmt = (d: ISODate, pattern = "d MMM yyyy") => format(parseISO(d), pattern);
export const weekStart = (d: ISODate, startsOn = 1): ISODate =>
  iso(startOfWeek(parseISO(d), { weekStartsOn: startsOn as 0 | 1 | 6 }));
export const range = (from: ISODate, to: ISODate): ISODate[] => {
  const n = daysBetween(from, to);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
};
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** The calendar date right now in the user's configured timezone, not the device's. */
export function todayIn(timezone: string, now = new Date()): ISODate {
  const parts = (tz: string) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
  let p;
  try {
    p = parts(timezone);
  } catch {
    p = parts("UTC");
  }
  return `${p.year}-${p.month}-${p.day}`;
}
export function timeIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}
export function relativeDay(d: ISODate, today: ISODate): string {
  const n = daysBetween(today, d);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n < 0) return `${-n} days ago`;
  return n < 14 ? `In ${n} days` : fmt(d, d.slice(0, 4) === today.slice(0, 4) ? "d MMM" : "d MMM yyyy");
}
