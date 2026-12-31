import { activityByDay } from "./achievements";
import { addDays, fmt, range, weekStart, weekday } from "./dates";
import { buildUnits, consistency, habitData } from "./habits";
import type { ISODate, Workspace } from "./types";

export const weeksBetween = (from: ISODate, to: ISODate): ISODate[] => {
  const out: ISODate[] = [];
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) out.push(w);
  return out;
};
export function weeklyActivity(ws: Workspace, from: ISODate, to: ISODate) {
  const days = activityByDay(ws);
  return weeksBetween(from, to).map((w) => ({ label: fmt(w, "d MMM"), value: range(w, addDays(w, 6)).reduce((n, d) => n + (d <= to ? (days.get(d) ?? 0) : 0), 0) }));
}
export function weeklyConsistency(ws: Workspace, from: ISODate, to: ISODate) {
  const units = ws.habits.flatMap((h) => buildUnits(habitData(ws, h), to));
  return weeksBetween(from, to).map((w) => ({ label: fmt(w, "d MMM"), value: consistency(units, w, addDays(w, 6) < to ? addDays(w, 6) : to) }));
}
export function weeklyHours(ws: Workspace, from: ISODate, to: ISODate) {
  return weeksBetween(from, to).map((w) => ({
    label: fmt(w, "d MMM"),
    value: Math.round((ws.progress_logs.filter((l) => l.kind === "time" && l.log_date >= w && l.log_date <= addDays(w, 6)).reduce((n, l) => n + l.amount, 0) / 60) * 10) / 10,
  }));
}
export function weekdayPattern(ws: Workspace, from: ISODate, to: ISODate) {
  const n = Array<number>(7).fill(0);
  for (const [d, c] of activityByDay(ws)) if (d >= from && d <= to) n[weekday(d)] += c;
  return [1, 2, 3, 4, 5, 6, 0].map((i) => ({ label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i], value: n[i] }));
}
