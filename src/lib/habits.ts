import { addDays, daysBetween, fmt, minDate, range, weekStart, weekday } from "./dates";
import type { Habit, HabitLog, HabitPause, HabitSchedule, ISODate, Workspace } from "./types";

/**
 * STREAK RULES
 * 1. A habit is judged only on "units" its schedule asked for: one day for daily / weekday / every-N-days
 *    schedules, one Monday-to-Sunday week for weekly targets.
 * 2. A unit is done, missed, pending (today or this week, still open) or excused.
 * 3. Done extends a streak. Missed ends it. Pending and excused do neither.
 * 4. Paused days are not scheduled. A weekly target cut short by a pause, start, end or schedule change
 *    is excused unless it was met anyway.
 * 5. Each day uses the schedule version in force that day, so edits never rewrite history.
 * 6. Switching between day-based and weekly-target schedules starts a new run; the old run stays on record.
 * 7. Completions on unscheduled days count towards total sessions only.
 */
export type UnitKind = "day" | "week";
export interface Unit {
  kind: UnitKind;
  start: ISODate;
  end: ISODate;
  state: "done" | "missed" | "pending" | "excused";
  achieved: number;
  expected: number;
}
export interface Run {
  kind: UnitKind;
  start: ISODate;
  end: ISODate;
  length: number;
}
export interface HabitStats {
  units: Unit[];
  current: number;
  longest: number;
  kind: UnitKind;
  runs: Run[]; // newest first
  total: number;
  week: number | null;
  month: number | null;
  overall: number | null;
}
export interface HabitData {
  habit: Habit;
  schedules: HabitSchedule[]; // sorted by effective_from
  pauses: HabitPause[];
  logs: Map<ISODate, HabitLog>;
}

export function habitData(ws: Workspace, habit: Habit): HabitData {
  return {
    habit,
    schedules: ws.habit_schedules
      .filter((s) => s.habit_id === habit.id)
      .sort((a, b) => a.effective_from.localeCompare(b.effective_from)),
    pauses: ws.habit_pauses.filter((p) => p.habit_id === habit.id),
    logs: new Map(ws.habit_logs.filter((l) => l.habit_id === habit.id).map((l) => [l.log_date, l])),
  };
}

export function scheduleOn(d: HabitData, date: ISODate): HabitSchedule | null {
  let found: HabitSchedule | null = null;
  for (const s of d.schedules) if (s.effective_from <= date) found = s;
  return found;
}
/** Within start/end dates and not paused. */
export function isLive(d: HabitData, date: ISODate): boolean {
  if (date < d.habit.start_date || (d.habit.end_date && date > d.habit.end_date)) return false;
  return !d.pauses.some((p) => p.start_date <= date && (!p.end_date || date <= p.end_date));
}
/** True on days the schedule allows. For weekly targets, that's any live day. */
export function isScheduled(d: HabitData, date: ISODate): boolean {
  const s = scheduleOn(d, date);
  if (!s || !isLive(d, date)) return false;
  if (s.frequency === "weekdays") return s.weekdays.includes(weekday(date));
  if (s.frequency === "interval") return daysBetween(s.effective_from, date) % (s.interval_days ?? 1) === 0;
  return true;
}

export function buildUnits(d: HabitData, today: ISODate): Unit[] {
  const units: Unit[] = [];
  if (d.habit.start_date > today) return units;
  const last = d.habit.end_date ? minDate(d.habit.end_date, today) : today;
  const done = (x: ISODate) => d.logs.get(x)?.completed === true;
  const seenWeeks = new Set<string>();

  for (const day of range(d.habit.start_date, last)) {
    const s = scheduleOn(d, day);
    if (!s) continue;
    if (s.frequency !== "weekly_target") {
      if (!isScheduled(d, day)) continue;
      const state = done(day) ? "done" : day === today ? "pending" : "missed";
      units.push({ kind: "day", start: day, end: day, state, achieved: done(day) ? 1 : 0, expected: 1 });
      continue;
    }
    const start = weekStart(day);
    const key = `${start}|${s.id}`;
    if (seenWeeks.has(key)) continue;
    seenWeeks.add(key);
    const week = range(start, addDays(start, 6));
    const live = week.filter((x) => scheduleOn(d, x)?.id === s.id && isLive(d, x));
    if (!live.length) continue;
    const expected = s.times_per_week ?? 1;
    const achieved = live.filter((x) => x <= today && done(x)).length;
    const state =
      achieved >= expected ? "done" : live[live.length - 1] >= today ? "pending" : live.length < 7 ? "excused" : "missed";
    units.push({ kind: "week", start: live[0], end: live[live.length - 1], state, achieved: Math.min(achieved, expected), expected });
  }
  return units;
}

const cache = new WeakMap<Workspace, Map<string, { data: HabitData; units: Unit[] }>>();
/** Every award reads the same units, so they are worked out once for each version of the plan. Plans are replaced, never edited in place. */
export function habitRecord(ws: Workspace, habit: Habit, today: ISODate): { data: HabitData; units: Unit[] } {
  const mine = cache.get(ws) ?? new Map<string, { data: HabitData; units: Unit[] }>();
  cache.set(ws, mine);
  const key = `${habit.id}|${today}`;
  const found = mine.get(key);
  if (found) return found;
  const data = habitData(ws, habit);
  const made = { data, units: buildUnits(data, today) };
  mine.set(key, made);
  return made;
}

export function buildRuns(units: Unit[]): { runs: Run[]; current: Run | null } {
  const runs: Run[] = [];
  let open: Run | null = null;
  for (const u of units) {
    if (u.state === "missed") open = null;
    if (u.state !== "done") continue;
    if (open && open.kind === u.kind) {
      open.end = u.end;
      open.length++;
    } else {
      open = { kind: u.kind, start: u.start, end: u.end, length: 1 };
      runs.push(open);
    }
  }
  return { runs, current: open };
}

/** Share of judged sessions completed. Pending and excused units are left out. Null = nothing to judge yet. */
export function consistency(units: Unit[], from: ISODate, to: ISODate): number | null {
  let achieved = 0;
  let expected = 0;
  for (const u of units) {
    if (u.state !== "done" && u.state !== "missed") continue;
    const at = minDate(u.end, to); // a target met early in the open week counts now
    if (at < from || u.start > to) continue;
    achieved += u.achieved;
    expected += u.expected;
  }
  return expected ? Math.round((achieved / expected) * 100) : null;
}

export function habitStats(d: HabitData, today: ISODate): HabitStats {
  const units = buildUnits(d, today);
  const { runs, current } = buildRuns(units);
  const kind: UnitKind = scheduleOn(d, today)?.frequency === "weekly_target" ? "week" : "day";
  const sameKind = runs.filter((r) => r.kind === kind);
  return {
    units,
    kind,
    current: current && current.kind === kind ? current.length : 0,
    longest: Math.max(0, ...(sameKind.length ? sameKind : runs).map((r) => r.length)),
    runs: [...runs].reverse(),
    total: [...d.logs.values()].filter((l) => l.completed).length,
    week: consistency(units, addDays(today, -6), today),
    month: consistency(units, addDays(today, -29), today),
    overall: consistency(units, d.habit.start_date, today),
  };
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function describeSchedule(s: Pick<HabitSchedule, "frequency" | "weekdays" | "times_per_week" | "interval_days"> | null): string {
  if (!s) return "Not scheduled";
  if (s.frequency === "daily") return "Every day";
  if (s.frequency === "weekly_target") return s.times_per_week === 1 ? "Once a week" : `${s.times_per_week} times a week`;
  if (s.frequency === "interval") return `Every ${s.interval_days} days`;
  return [...s.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((n) => DAY[n]).join(", ");
}
export const runLabel = (r: Run) => `${fmt(r.start, "d MMM yyyy")} to ${fmt(r.end, "d MMM yyyy")}`;
export const countUnits = (n: number, kind: UnitKind) =>
  `${n} ${kind === "week" ? (n === 1 ? "week" : "weeks") : n === 1 ? "session" : "sessions"}`;
