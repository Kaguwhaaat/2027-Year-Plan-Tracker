import { addDays, minDate } from "./dates";
import { buildRuns, type Unit, type UnitKind } from "./habits";
import { goalOf } from "./hierarchy";
import { progressHistory, type PeriodStats, type UnitMap } from "./numbers";
import { goalHabits, goalTasks, num } from "./progress";
import type { Goal, Habit, ISODate, ProgressLog, Workspace } from "./types";

/* What is behind a figure: the person's own records, never a summary of a summary. Each list adds up to the figure it explains. */
export type RecordKind = "session" | "task" | "milestone" | "goal" | "entry";
export const KIND_LABEL: Record<RecordKind, string> = { session: "Habit session", task: "Task done", milestone: "Milestone done", goal: "Goal completed", entry: "Progress logged" };
export interface Done { id: string; kind: RecordKind; date: ISODate; title: string; detail: string; goal: Goal | null }

const amount = (l: ProgressLog, unit = "") => (l.kind === "percentage" ? `${num(l.amount)}%` : l.kind === "time" ? `${num(l.amount / 60)} h` : `${l.amount > 0 ? "+" : ""}${num(l.amount)} ${unit}`.trim());
const unitOf = (h: Habit) => h.unit || (h.tracking_method === "duration" ? "minutes" : "");

/** Everything `activityByDay` counts between two days, oldest first. */
export function recordsIn(ws: Workspace, from: ISODate, to: ISODate): Done[] {
  const inside = (d: ISODate | null): d is ISODate => d !== null && d >= from && d <= to;
  const habits = new Map(ws.habits.map((h) => [h.id, h])), goals = new Map(ws.goals.map((g) => [g.id, g]));
  const out: Done[] = [];
  for (const l of ws.habit_logs) if (l.completed && inside(l.log_date)) {
    const h = habits.get(l.habit_id);
    out.push({ id: l.id, kind: "session", date: l.log_date, title: h?.name ?? "Habit", detail: [l.value !== null && h ? `${num(l.value)} ${unitOf(h)}`.trim() : "", l.note].filter(Boolean).join(". "), goal: h ? goalOf(ws, h) ?? null : null });
  }
  for (const l of ws.progress_logs) if (inside(l.log_date)) {
    const g = goals.get(l.goal_id) ?? null;
    out.push({ id: l.id, kind: "entry", date: l.log_date, title: g?.title ?? "Goal", detail: [amount(l, g?.unit), l.note].filter(Boolean).join(". "), goal: g });
  }
  for (const t of ws.tasks) if (inside(t.completed_on)) out.push({ id: t.id, kind: "task", date: t.completed_on, title: t.title, detail: "", goal: goalOf(ws, t) ?? null });
  for (const m of ws.milestones) if (inside(m.completed_on)) out.push({ id: m.id, kind: "milestone", date: m.completed_on, title: m.title, detail: "", goal: goalOf(ws, m) ?? null });
  for (const g of ws.goals) if (inside(g.completed_on)) out.push({ id: g.id, kind: "goal", date: g.completed_on, title: g.title, detail: "", goal: g });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** Sessions done and due for each habit, judged the same way as the consistency figure for those days. */
export interface Judged { habit: Habit; done: number; due: number }
export function sessionsBehind(ws: Workspace, units: UnitMap, from: ISODate, to: ISODate, today: ISODate): Judged[] {
  return ws.habits.flatMap((habit) => {
    const judged = (units.get(habit.id) ?? []).filter((u) => (u.state === "done" || u.state === "missed") && (to >= today || u.end <= to) && minDate(u.end, to) >= from && u.start <= to);
    const due = judged.reduce((n, u) => n + u.expected, 0);
    return due ? [{ habit, due, done: judged.reduce((n, u) => n + u.achieved, 0) }] : [];
  });
}

export type Measure = Exclude<keyof PeriodStats, "entries">;
export type Behind = { records: Done[] } | { judged: Judged[] };
const ONLY: Partial<Record<Measure, (r: Done) => boolean>> = {
  sessions: (r) => r.kind === "session", tasks: (r) => r.kind === "task", milestones: (r) => r.kind === "milestone", goals: (r) => r.kind === "goal",
};
/** The records a single measure was counted from. */
export function behind(ws: Workspace, units: UnitMap, measure: Measure, from: ISODate, to: ISODate, today: ISODate): Behind {
  if (measure === "consistency") return { judged: sessionsBehind(ws, units, from, to, today) };
  if (measure === "hours") return { records: recordsIn({ ...ws, progress_logs: ws.progress_logs.filter((l) => l.kind === "time") }, from, to).filter((r) => r.kind === "entry") };
  const only = ONLY[measure];
  return { records: recordsIn(ws, from, to).filter((r) => !only || only(r)) };
}

/** What a goal's own percentage is measured by, and nothing else. */
export function goalRecords(ws: Workspace, g: Goal, from: ISODate, to: ISODate): Done[] {
  const habits = g.progress_type === "habits" ? goalHabits(ws, g.id) : [], ids = new Set(habits.map((h) => h.id));
  const tasks = new Set(g.progress_type === "checklist" ? goalTasks(ws, g.id).map((t) => t.id) : []);
  return recordsIn({ ...ws, habit_logs: ws.habit_logs.filter((l) => ids.has(l.habit_id)), progress_logs: ws.progress_logs.filter((l) => l.goal_id === g.id && l.kind === g.progress_type) }, from, to)
    .filter((r) => r.kind === "session" || r.kind === "entry" || (r.kind === "task" && tasks.has(r.id)) || (r.kind === "milestone" && g.progress_type === "milestones" && r.goal?.id === g.id && ws.milestones.some((m) => m.id === r.id && m.goal_id === g.id)));
}
/** The points on a goal's line, each with the days since the point before it. The first takes in everything up to then. */
export function goalPoints(ws: Workspace, g: Goal, units: UnitMap, from: ISODate, to: ISODate, today: ISODate) {
  const points = progressHistory(ws, g, units, from, to, today);
  return points.map((p, i) => ({ ...p, since: i ? addDays(points[i - 1].date, 1) : "0001-01-01" }));
}

/** Where a day sits in a streak: the third of nineteen, say. Null when the day isn't part of one. */
export function streakAt(units: Unit[], day: ISODate): { nth: number; length: number; kind: UnitKind; start: ISODate; end: ISODate } | null {
  const unit = units.find((u) => u.state === "done" && u.start <= day && day <= u.end);
  const run = unit && buildRuns(units).runs.find((r) => r.kind === unit.kind && r.start <= unit.start && unit.end <= r.end);
  if (!run) return null;
  return { nth: units.filter((u) => u.state === "done" && u.kind === run.kind && u.start >= run.start && u.start <= unit.start).length, length: run.length, kind: run.kind, start: run.start, end: run.end };
}
