import { addDays } from "./dates";
import { goalOf, parentPatch, TABLE_OF, titleOf, typeLabel, findEntity, type NodeRef, type ParentRef } from "./hierarchy";
import { num } from "./progress";
import type { Op } from "./ops";
import type {
  Category, Goal, Habit, HabitLog, HabitSchedule, ISODate, MapFields, Milestone, ProgressLog, Task, Workspace,
} from "./types";

/** Every change the app can make, as pure functions that return a list of writes. */
export const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const placed: MapFields = { map_x: null, map_y: null, map_collapsed: false, map_linked: true };

const log = (type: string, title: string, today: ISODate, goal_id: string | null = null): Op => ({
  t: "insert", table: "activity",
  row: { id: uid(), type, title, goal_id, event_date: today, created_at: now() },
});
const patch = (table: "goals" | "milestones" | "tasks" | "habits" | "categories", id: string, p: Record<string, unknown>): Op => ({ t: "patch", table, id, patch: p });

type New<T, D extends keyof T> = Partial<T> & Pick<T, D>;

export function createCategory(v: New<Category, "name">): Op[] {
  return [{ t: "insert", table: "categories", row: { id: uid(), description: "", color: "#D52B26", created_at: now(), ...placed, ...v } }];
}
export function createGoal(v: New<Goal, "title">, today: ISODate): Op[] {
  const row: Goal = {
    id: uid(), category_id: null, parent_goal_id: null, description: "", motivation: "", color: null, start_date: null,
    target_date: null, priority: "medium", status: "not_started", progress_type: "milestones", target_value: null, unit: "",
    completed_on: null, created_at: now(), ...placed, ...v,
  };
  return [{ t: "insert", table: "goals", row }, log("goal_created", `Added goal: ${row.title}`, today, row.id)];
}
export function createMilestone(v: New<Milestone, "title">): Op[] {
  return [{ t: "insert", table: "milestones", row: {
    id: uid(), goal_id: null, kind: "milestone", description: "", color: null, priority: "medium", target_date: null,
    completed_on: null, created_at: now(), ...placed, ...v } }];
}
export function createTask(v: New<Task, "title">): Op[] {
  return [{ t: "insert", table: "tasks", row: {
    id: uid(), goal_id: null, milestone_id: null, description: "", color: null, priority: "medium", due_date: null,
    completed_on: null, created_at: now(), ...placed, ...v } }];
}
export type ScheduleInput = Pick<HabitSchedule, "frequency" | "weekdays" | "times_per_week" | "interval_days">;
export function createHabit(v: New<Habit, "name" | "start_date">, schedule: ScheduleInput, today: ISODate): Op[] {
  const row: Habit = {
    id: uid(), goal_id: null, milestone_id: null, description: "", color: null, status: "active", tracking_method: "check",
    target_value: null, unit: "", end_date: null, reminder_time: null, created_at: now(), ...placed, ...v,
  };
  return [
    { t: "insert", table: "habits", row },
    { t: "insert", table: "habit_schedules", row: { id: uid(), habit_id: row.id, effective_from: row.start_date, ...schedule } },
    log("habit_created", `Added habit: ${row.name}`, today, row.goal_id),
  ];
}

export function updateGoal(ws: Workspace, id: string, p: Partial<Goal>, today: ISODate): Op[] {
  const g = ws.goals.find((x) => x.id === id);
  if (!g) return [];
  const status = p.status ?? g.status;
  const next: Partial<Goal> = { ...p };
  if (status === "completed" && !g.completed_on) next.completed_on = today;
  if (status !== "completed" && status !== "archived" && g.completed_on) next.completed_on = null;
  const ops: Op[] = [patch("goals", id, next)];
  if (status !== g.status) {
    const verb = { completed: "Completed goal", archived: "Archived goal", on_hold: "Put goal on hold", in_progress: "Started goal", not_started: "Reset goal" }[status];
    ops.push(log(status === "completed" ? "goal_completed" : "goal_status", `${verb}: ${p.title ?? g.title}`, today, id));
  }
  return ops;
}

/** Recording work on a goal that hasn't started moves it to in progress. */
const startGoal = (goal: Goal | undefined): Op[] => (goal?.status === "not_started" ? [patch("goals", goal.id, { status: "in_progress" })] : []);

export function setDone(ws: Workspace, type: "milestone" | "task", id: string, done: boolean, today: ISODate): Op[] {
  const x = ws[TABLE_OF[type]].find((e) => e.id === id) as Milestone | Task | undefined;
  if (!x || Boolean(x.completed_on) === done) return [];
  const goal = goalOf(ws, x);
  const label = typeLabel({ type, id }, x).toLowerCase();
  return [
    patch(TABLE_OF[type] as "tasks", id, { completed_on: done ? today : null }),
    ...(done ? [log(`${type}_completed`, `Completed ${label}: ${x.title}`, today, goal?.id ?? null), ...startGoal(goal)] : []),
  ];
}

export function logProgress(ws: Workspace, goal: Goal, v: Pick<ProgressLog, "kind" | "amount" | "log_date" | "note">, today: ISODate): Op[] {
  const text = v.kind === "percentage" ? `${num(v.amount)}%`
    : v.kind === "time" ? `${num(v.amount / 60)} h` : `${v.amount > 0 ? "+" : ""}${num(v.amount)} ${goal.unit}`.trim();
  return [
    { t: "insert", table: "progress_logs", row: { id: uid(), goal_id: goal.id, created_at: now(), ...v } },
    log("progress", `Logged ${text} on ${goal.title}`, today, goal.id),
    ...startGoal(goal),
  ];
}

/** Whether an entry counts as a finished session. Decided when it is saved, so later target changes don't rewrite it. */
export const meetsTarget = (h: Habit, value: number | null) =>
  h.tracking_method === "check" ? true : value !== null && value > 0 && (!h.target_value || value >= h.target_value);

export function logHabit(ws: Workspace, h: Habit, date: ISODate, v: Partial<Pick<HabitLog, "completed" | "value" | "note">>, today: ISODate): Op[] {
  const old = ws.habit_logs.find((l) => l.habit_id === h.id && l.log_date === date);
  const next = { completed: old?.completed ?? false, value: old?.value ?? null, note: old?.note ?? "", ...v };
  if (!next.completed && next.value === null && !next.note) return old ? [{ t: "delete", table: "habit_logs", id: old.id }] : [];
  const save: Op = old
    ? { t: "patch", table: "habit_logs", id: old.id, patch: next }
    : { t: "insert", table: "habit_logs", row: { id: uid(), habit_id: h.id, log_date: date, ...next } };
  return [save, ...(next.completed && !old?.completed ? startGoal(goalOf(ws, h)) : []), ...(next.completed && !old?.completed ? [log("habit", `Kept ${h.name}`, today, goalOf(ws, h)?.id ?? null)] : [])];
}

const sameSchedule = (a: ScheduleInput, b: ScheduleInput) =>
  a.frequency === b.frequency &&
  (a.frequency !== "weekdays" || [...a.weekdays].sort().join() === [...b.weekdays].sort().join()) &&
  (a.frequency !== "weekly_target" || a.times_per_week === b.times_per_week) &&
  (a.frequency !== "interval" || a.interval_days === b.interval_days);

/** A changed schedule starts today as a new version. Earlier days keep the old one. */
export function updateHabit(ws: Workspace, h: Habit, p: Partial<Habit>, schedule: ScheduleInput, today: ISODate): Op[] {
  const ops: Op[] = [patch("habits", h.id, p)];
  const start = p.start_date ?? h.start_date;
  const versions = ws.habit_schedules.filter((s) => s.habit_id === h.id).sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  const latest = versions.at(-1);
  // An earlier start date extends the first schedule back to cover it.
  if (versions[0] && start < versions[0].effective_from)
    ops.push({ t: "patch", table: "habit_schedules", id: versions[0].id, patch: { effective_from: start } });
  if (!latest || !sameSchedule(latest, schedule)) {
    const from = start > today ? start : today;
    if (latest && (latest.effective_from >= from || h.start_date > today))
      ops.push({ t: "patch", table: "habit_schedules", id: latest.id, patch: { ...schedule } });
    else ops.push({ t: "insert", table: "habit_schedules", row: { id: uid(), habit_id: h.id, effective_from: from, ...schedule } });
  }
  return ops;
}

/** Pausing and archiving both stop the schedule from today; resuming reopens it from today. */
export function setHabitStatus(ws: Workspace, h: Habit, status: Habit["status"], today: ISODate): Op[] {
  if (h.status === status) return [];
  const open = ws.habit_pauses.find((p) => p.habit_id === h.id && !p.end_date);
  const ops: Op[] = [patch("habits", h.id, { status })];
  if (status === "active" && open)
    ops.push(open.start_date >= today
      ? { t: "delete", table: "habit_pauses", id: open.id }
      : { t: "patch", table: "habit_pauses", id: open.id, patch: { end_date: addDays(today, -1) } });
  if (status !== "active" && !open) {
    // A session already finished today still counts, so the pause starts tomorrow.
    const doneToday = ws.habit_logs.some((l) => l.habit_id === h.id && l.log_date === today && l.completed);
    ops.push({ t: "insert", table: "habit_pauses", row: { id: uid(), habit_id: h.id, start_date: doneToday ? addDays(today, 1) : today, end_date: null } });
  }
  const verb = { active: "Resumed", paused: "Paused", archived: "Archived" }[status];
  return [...ops, log("habit_status", `${verb} habit: ${h.name}`, today, goalOf(ws, h)?.id ?? null)];
}

export const setParent = (ref: NodeRef, parent: ParentRef): Op[] => [patch(TABLE_OF[ref.type], ref.id, parentPatch(ref.type, parent))];
export const linkRelated = (a: NodeRef, b: NodeRef): Op[] => [{ t: "insert", table: "map_links", row: {
  id: uid(), source_type: a.type, source_id: a.id, target_type: b.type, target_id: b.id } }];
export const deleteEntity = (ref: NodeRef): Op[] => [{ t: "delete", table: TABLE_OF[ref.type], id: ref.id }];

/** Plain-language summary of what a deletion takes with it. */
export function deletionImpact(ws: Workspace, ref: NodeRef): string {
  const n = (c: number, w: string) => (c ? [`${c} ${w}${c === 1 ? "" : "s"}`] : []);
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
  const e = findEntity(ws, ref);
  if (!e) return "";
  let gone: string[] = [];
  let kept: string[] = [];
  if (ref.type === "category") kept = n(ws.goals.filter((g) => g.category_id === ref.id).length, "goal");
  if (ref.type === "goal") {
    const ms = ws.milestones.filter((m) => m.goal_id === ref.id).map((m) => m.id);
    gone = [
      ...n(ms.length, "milestone"),
      ...n(ws.tasks.filter((t) => t.goal_id === ref.id || (t.milestone_id && ms.includes(t.milestone_id))).length, "task"),
      ...n(ws.progress_logs.filter((l) => l.goal_id === ref.id).length, "progress entry").map((s) => s.replace("entrys", "entries")),
      ...n(ws.notes.filter((l) => l.goal_id === ref.id).length, "note or reflection").map((s) => s.replace("note or reflections", "notes and reflections")),
    ];
    kept = [...n(ws.goals.filter((g) => g.parent_goal_id === ref.id).length, "sub-goal"),
      ...n(ws.habits.filter((h) => h.goal_id === ref.id || (h.milestone_id && ms.includes(h.milestone_id))).length, "linked habit")];
  }
  if (ref.type === "milestone") {
    gone = n(ws.tasks.filter((t) => t.milestone_id === ref.id).length, "task");
    kept = n(ws.habits.filter((h) => h.milestone_id === ref.id).length, "linked habit");
  }
  if (ref.type === "habit") gone = n(ws.habit_logs.filter((l) => l.habit_id === ref.id).length, "daily record");
  return [
    `"${titleOf(e)}" will be permanently deleted${gone.length ? `, along with ${list(gone)}` : ""}.`,
    kept.length ? `${list(kept)} will be kept without a parent.` : "",
    "This can't be undone.",
  ].filter(Boolean).join(" ");
}
