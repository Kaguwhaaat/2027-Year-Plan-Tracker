import { activityByDay } from "./achievements";
import { weeksBetween } from "./analytics";
import { addDays, daysBetween, fmt, maxDate, minDate, range, weekStart, weekday } from "./dates";
import { buildUnits, consistency, habitData, isScheduled, scheduleOn, type HabitData, type Unit } from "./habits";
import { categoryOf, goalOf } from "./hierarchy";
import { goalHabits, goalProgress, goalTasks, PROGRESS_LABEL } from "./progress";
import { PLAN_YEAR, type Goal, type ISODate, type Milestone, type ProgressType, type Workspace } from "./types";

/* Filters ------------------------------------------------------------------ */
export type RangeKey = "4" | "12" | "26" | "year" | "custom";
export interface NumberFilters {
  range: RangeKey;
  from: string;
  to: string;
  category: string; // an id, or "none" for work outside any category
  goal: string;
  habit: string;
  type: ProgressType | "";
}
export const NO_FILTERS: NumberFilters = { range: "12", from: "", to: "", category: "", goal: "", habit: "", type: "" };

const realDate = (s: string | null) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const t = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s ? s : "";
};
/** Anything unrecognised in the address is ignored. */
export function readFilters(q: { get: (k: string) => string | null }): NumberFilters {
  const r = q.get("range") ?? "";
  const type = q.get("type") ?? "";
  return {
    range: (["4", "12", "26", "year", "custom"].includes(r) ? r : "12") as RangeKey,
    from: realDate(q.get("from")), to: realDate(q.get("to")),
    category: q.get("category") ?? "", goal: q.get("goal") ?? "", habit: q.get("habit") ?? "",
    type: Object.hasOwn(PROGRESS_LABEL, type) ? (type as ProgressType) : "",
  };
}
export function writeFilters(f: NumberFilters): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v && v !== NO_FILTERS[k as keyof NumberFilters] && (f.range === "custom" || (k !== "from" && k !== "to"))) q.set(k, v);
  return q.toString();
}

/** Presets run in whole weeks, Monday first, ending with this week. No range runs past today or back more than three years. */
export function resolveRange(f: Pick<NumberFilters, "range" | "from" | "to">, today: ISODate): { from: ISODate; to: ISODate } {
  const weeks = (n: number) => ({ from: addDays(weekStart(today), -7 * (n - 1)), to: today });
  const jan1 = `${PLAN_YEAR}-01-01`;
  if (f.range === "year") return today >= jan1 ? { from: jan1, to: minDate(today, `${PLAN_YEAR}-12-31`) } : weeks(12);
  if (f.range !== "custom") return weeks(Number(f.range));
  const clamp = (d: ISODate) => maxDate(addDays(today, -1095), minDate(d, today));
  const a = clamp(f.from || weeks(12).from), b = clamp(f.to || today);
  return { from: minDate(a, b), to: maxDate(a, b) };
}

function family(ws: Workspace, id: string): Set<string> {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const g of ws.goals) if (g.parent_goal_id && out.has(g.parent_goal_id) && !out.has(g.id)) { out.add(g.id); grew = true; }
  }
  return out;
}
/** The same plan, cut down to the goals that match and the work recorded against them. A goal brings its sub-goals. */
export function scopeTo(ws: Workspace, f: Partial<Pick<NumberFilters, "category" | "goal" | "type">>): Workspace {
  if (!f.category && !f.goal && !f.type) return ws;
  const kin = f.goal ? family(ws, f.goal) : null;
  const goals = ws.goals.filter((g) => (!kin || kin.has(g.id)) && (!f.type || g.progress_type === f.type) && (!f.category || (categoryOf(ws, g)?.id ?? "none") === f.category));
  const ids = new Set(goals.map((g) => g.id));
  const loose = f.category === "none" && !f.goal && !f.type;
  const fits = (x: { goal_id: string | null; milestone_id?: string | null }) => { const g = goalOf(ws, x); return g ? ids.has(g.id) : loose; };
  const habits = ws.habits.filter(fits);
  const hs = new Set(habits.map((h) => h.id));
  return {
    ...ws, goals, habits, milestones: ws.milestones.filter(fits), tasks: ws.tasks.filter(fits),
    habit_logs: ws.habit_logs.filter((l) => hs.has(l.habit_id)), progress_logs: ws.progress_logs.filter((l) => ids.has(l.goal_id)),
  };
}
/** One habit's sessions and nothing else. */
export const onlyHabit = (ws: Workspace, id: string): Workspace => (!id ? ws : {
  ...ws, goals: [], milestones: [], tasks: [], progress_logs: [], habits: ws.habits.filter((h) => h.id === id), habit_logs: ws.habit_logs.filter((l) => l.habit_id === id),
});
/** Drops choices that no longer exist or that contradict a wider filter, so a chart is never blank for a hidden reason. */
export function tidyFilters(ws: Workspace, f: NumberFilters): NumberFilters {
  const category = f.category === "none" || ws.categories.some((c) => c.id === f.category) ? f.category : "";
  const goal = scopeTo(ws, { category, type: f.type }).goals.some((g) => g.id === f.goal) ? f.goal : "";
  const habit = scopeTo(ws, { category, type: f.type, goal }).habits.some((h) => h.id === f.habit) ? f.habit : "";
  return { ...f, category, goal, habit };
}

/* Habits -------------------------------------------------------------------- */
export type UnitMap = Map<string, Unit[]>;
export const unitMap = (ws: Workspace, today: ISODate): UnitMap => new Map(ws.habits.map((h) => [h.id, buildUnits(habitData(ws, h), today)]));
const unitsOf = (ws: Workspace, units: UnitMap) => ws.habits.flatMap((h) => units.get(h.id) ?? []);

/** Consistency inside a window. A weekly target counts once, in the window where its week ends. */
export const windowConsistency = (units: Unit[], from: ISODate, to: ISODate, today: ISODate) =>
  consistency(to >= today ? units : units.filter((u) => u.end <= to), from, to);

export type DayState = "done" | "missed" | "off" | "paused" | "free" | "open" | "outside";
export const DAY_LABEL: Record<DayState, string> = {
  done: "done", missed: "missed", off: "not scheduled", paused: "paused", free: "not done, any day counts towards the week", open: "still open today", outside: "outside the habit's dates",
};
export function dayState(d: HabitData, day: ISODate, today: ISODate): DayState {
  if (d.logs.get(day)?.completed) return "done";
  if (day > today || day < d.habit.start_date || (d.habit.end_date && day > d.habit.end_date)) return "outside";
  if (d.pauses.some((p) => p.start_date <= day && (!p.end_date || day <= p.end_date))) return "paused";
  if (!isScheduled(d, day)) return "off";
  if (scheduleOn(d, day)?.frequency === "weekly_target") return "free";
  return day === today ? "open" : "missed";
}

/* Summaries. Each measure is counted on its own and never blended. ----------- */
export interface PeriodStats {
  things: number; activeDays: number; sessions: number; tasks: number; milestones: number; goals: number; entries: number; hours: number;
  consistency: number | null;
}
export function periodStats(ws: Workspace, units: UnitMap, from: ISODate, to: ISODate, today: ISODate): PeriodStats {
  const inside = (d: ISODate | null) => d !== null && d >= from && d <= to;
  const days = [...activityByDay(ws)].filter(([d]) => inside(d));
  const logs = ws.progress_logs.filter((l) => inside(l.log_date));
  return {
    things: days.reduce((n, [, c]) => n + c, 0), activeDays: days.length,
    sessions: ws.habit_logs.filter((l) => l.completed && inside(l.log_date)).length,
    tasks: ws.tasks.filter((t) => inside(t.completed_on)).length,
    milestones: ws.milestones.filter((m) => inside(m.completed_on)).length,
    goals: ws.goals.filter((g) => inside(g.completed_on)).length,
    entries: logs.length,
    hours: Math.round((logs.filter((l) => l.kind === "time").reduce((n, l) => n + l.amount, 0) / 60) * 10) / 10,
    consistency: windowConsistency(unitsOf(ws, units), from, to, today),
  };
}
export const monthEnd = (month: string): ISODate => addDays(`${addDays(`${month}-01`, 31).slice(0, 7)}-01`, -1);
export const monthStats = (ws: Workspace, units: UnitMap, month: string, today: ISODate): PeriodStats | null =>
  `${month}-01` > today ? null : periodStats(ws, units, `${month}-01`, minDate(monthEnd(month), today), today);
export const yearMonths = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
/** The plan's year, plus any other year that holds records. */
export const recordedYears = (ws: Workspace, today: ISODate) =>
  [...new Set([PLAN_YEAR, ...[...activityByDay(ws).keys()].filter((d) => d <= today).map((d) => Number(d.slice(0, 4)))])].sort();

export function weeklyNumbers(ws: Workspace, units: UnitMap, from: ISODate, to: ISODate, today: ISODate) {
  const days = activityByDay(ws);
  const all = unitsOf(ws, units);
  return weeksBetween(from, to).map((w) => {
    const a = maxDate(w, from), b = minDate(addDays(w, 6), to);
    const minutes = ws.progress_logs.filter((l) => l.kind === "time" && l.log_date >= a && l.log_date <= b).reduce((n, l) => n + l.amount, 0);
    return { from: a, to: b, label: fmt(a, "d MMM"), things: range(a, b).reduce((n, d) => n + (days.get(d) ?? 0), 0), consistency: windowConsistency(all, a, b, today), hours: Math.round((minutes / 60) * 10) / 10 };
  });
}
export function weekdayTotals(ws: Workspace, from: ISODate, to: ISODate) {
  const n = Array<number>(7).fill(0);
  for (const [d, c] of activityByDay(ws)) if (d >= from && d <= to) n[weekday(d)] += c;
  return [1, 2, 3, 4, 5, 6, 0].map((i) => ({ day: i, label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i], value: n[i] }));
}

/* Goals ----------------------------------------------------------------------- */
const goalUnits = (ws: Workspace, g: Goal, units: UnitMap) => goalHabits(ws, g.id).flatMap((h) => units.get(h.id) ?? []);
/** The first day a goal had something recorded that its progress is measured by. */
export function firstRecord(ws: Workspace, g: Goal, units: UnitMap): ISODate | null {
  const days: (ISODate | null)[] =
    g.progress_type === "milestones" ? ws.milestones.filter((m) => m.goal_id === g.id).map((m) => m.completed_on)
      : g.progress_type === "checklist" ? goalTasks(ws, g.id).map((t) => t.completed_on)
        : g.progress_type === "habits" ? goalUnits(ws, g, units).filter((u) => (u.state === "done" || u.state === "missed") && (!g.start_date || u.end >= g.start_date)).map((u) => u.end)
          : ws.progress_logs.filter((l) => l.goal_id === g.id && l.kind === g.progress_type).map((l) => l.log_date);
  return days.filter((d): d is ISODate => Boolean(d)).sort()[0] ?? null;
}
/** Progress as it stood on a day, measured against the plan as it is now. Null before the first record. */
export function progressOn(ws: Workspace, g: Goal, units: UnitMap, day: ISODate, today: ISODate): number | null {
  const first = firstRecord(ws, g, units);
  if (!first || (first > day && day < today)) return null;
  if (g.progress_type !== "habits") return goalProgress(ws, g, today, day).percent;
  return windowConsistency(goalUnits(ws, g, units), g.start_date ?? addDays(day, -3650), day, today);
}
export function progressHistory(ws: Workspace, g: Goal, units: UnitMap, from: ISODate, to: ISODate, today: ISODate, points = 24) {
  const first = firstRecord(ws, g, units);
  if (!first || first > to) return [];
  const start = maxDate(from, first);
  const span = daysBetween(start, to), n = Math.min(points, span);
  return Array.from({ length: n + 1 }, (_, i) => addDays(start, n ? Math.round((span * i) / n) : 0)).map((d) => ({ date: d, label: fmt(d, "d MMM"), value: progressOn(ws, g, units, d, today) }));
}

/* Categories and milestones ------------------------------------------------------ */
export interface CategoryRow { id: string; name: string; color: string; open: number; total: number; done: number; stats: PeriodStats }
export function categoryBreakdown(ws: Workspace, f: NumberFilters, units: UnitMap, from: ISODate, to: ISODate, today: ISODate): CategoryRow[] {
  const all = [...ws.categories.map((c) => ({ id: c.id, name: c.name, color: c.color })), { id: "none", name: "No category", color: "transparent" }];
  return all.filter((c) => !f.category || c.id === f.category).flatMap((c) => {
    const part = scopeTo(ws, { category: c.id, goal: f.goal, type: f.type });
    if (f.habit && !part.habits.some((h) => h.id === f.habit)) return [];
    if (!part.goals.length && !part.habits.length && !part.tasks.length && !part.milestones.length && (c.id === "none" || f.goal || f.type)) return [];
    const live = part.goals.filter((g) => g.status !== "archived");
    const done = live.filter((g) => g.status === "completed").length;
    return [{ ...c, open: live.length - done, total: live.length, done, stats: periodStats(onlyHabit(part, f.habit), units, from, to, today) }];
  });
}

export type MilestoneState = "done" | "overdue" | "upcoming" | "undated";
export interface TimelineItem { m: Milestone; date: ISODate | null; state: MilestoneState }
/** Completed inside the range, plus everything still to do. Ordered by date, undated last. */
export function milestoneTimeline(ws: Workspace, from: ISODate, to: ISODate, today: ISODate): TimelineItem[] {
  return ws.milestones.flatMap((m): TimelineItem[] => {
    if (m.completed_on) return m.completed_on >= from && m.completed_on <= to ? [{ m, date: m.completed_on, state: "done" }] : [];
    if (!m.target_date) return [{ m, date: null, state: "undated" }];
    return [{ m, date: m.target_date, state: m.target_date < today ? "overdue" : "upcoming" }];
  }).sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.m.title.localeCompare(b.m.title));
}
