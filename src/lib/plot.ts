import { addDays, daysBetween, fmt, weekStart } from "./dates";
import type { ISODate } from "./types";

/** Round steps up the side of a chart, at most four, with room for the tallest mark. */
export function scale(max: number): { top: number; ticks: number[] } {
  for (let size = 1; ; size *= 10) for (const k of [1, 2, 5]) {
    const step = k * size, n = Math.max(1, Math.ceil(max / step));
    if (n <= 4) return { top: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
  }
}
/** Which marks get a name underneath. Counts back from the newest, which always has one. */
export const named = (n: number, most = 6): number[] => { const every = Math.max(1, Math.ceil(n / most)); return Array.from({ length: n }, (_, i) => i).filter((i) => (n - 1 - i) % every === 0); };
/** Where a key moves to along `n` marks. `row` is how far up and down jump. Null when the key isn't for moving. */
export function moveTo(key: string, at: number, n: number, row = 1): number | null {
  const by = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: row === 1 ? -1 : row, ArrowUp: row === 1 ? 1 : -row, PageDown: 30, PageUp: -30 } as Record<string, number>)[key];
  const to = key === "Home" ? 0 : key === "End" ? n - 1 : by === undefined ? null : at + by;
  return to === null ? null : Math.max(0, Math.min(n - 1, to));
}

/* The milestone timeline is a window on a longer strip. Both are measured in days from the strip's first day. */
export interface View { from: number; days: number }
export const CLOSEST = 14;
const inside = (v: View, total: number): View => { const days = Math.min(total, Math.max(Math.min(CLOSEST, total), v.days)); return { days, from: Math.max(0, Math.min(total - days, v.from)) }; };
/** Closer when `by` is under 1. The day under `anchor` (0 is the left edge, 1 the right) stays where it is. */
export const zoomView = (v: View, by: number, anchor: number, total: number): View => {
  const days = Math.min(total, Math.max(Math.min(CLOSEST, total), v.days * by));
  return inside({ days, from: v.from + anchor * (v.days - days) }, total);
};
export const panView = (v: View, days: number, total: number): View => inside({ ...v, from: v.from + days }, total);
/** The strip: every date with a fortnight to spare at each end. */
export function strip(dates: ISODate[], today: ISODate): { start: ISODate; total: number } {
  const all = [...dates, today].sort();
  const start = addDays(all[0], -14);
  return { start, total: Math.max(90, daysBetween(start, all[all.length - 1]) + 14) };
}
/** Mondays when close in, first days of months when further out, thinned so their names never touch. */
export function viewTicks(start: ISODate, v: View, most: number): { date: ISODate; at: number; label: string }[] {
  const from = addDays(start, Math.floor(v.from)), last = addDays(start, Math.ceil(v.from + v.days));
  const weeks = v.days / 7 <= most, dates: ISODate[] = [];
  if (weeks) for (let d = weekStart(from); d <= last; d = addDays(d, 7)) dates.push(d);
  else for (let d = `${from.slice(0, 7)}-01`; d <= last; d = `${addDays(d, 32).slice(0, 7)}-01`) dates.push(d);
  const every = weeks ? 1 : [1, 2, 3, 6, 12].find((k) => dates.length / k <= most) ?? 12;
  return dates.filter((d) => weeks || (Number(d.slice(5, 7)) - 1) % every === 0)
    .map((date) => ({ date, at: (daysBetween(start, date) - v.from) / v.days, label: weeks ? fmt(date, "d MMM") : fmt(date, date.slice(5, 7) === "01" ? "MMM yyyy" : "MMM") }))
    .filter((t) => t.at >= 0 && t.at <= 1);
}
/** Neighbours too close to tell apart become one mark. `at` and `gap` share a unit. */
export function clusters<T extends { at: number }>(items: T[], gap: number): T[][] {
  const out: T[][] = [];
  for (const x of [...items].sort((a, b) => a.at - b.at)) { const last = out.at(-1); if (last && x.at - last[0].at < gap) last.push(x); else out.push([x]); }
  return out;
}
