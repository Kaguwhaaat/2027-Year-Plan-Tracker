import { consistency, buildUnits, habitData } from "./habits";
import { addDays } from "./dates";
import type { Goal, ISODate, ProgressLog, ProgressType, Task, Workspace } from "./types";

export interface Progress {
  type: ProgressType;
  /** 0-100, capped. Null when there is nothing to measure yet. */
  percent: number | null;
  /** Amount beyond the target, shown separately from the capped percentage. */
  over: number;
  /** "complete" for work done, "consistent" for habits. They are different claims. */
  word: "complete" | "consistent";
  detail: string;
}
export const PROGRESS_LABEL: Record<ProgressType, string> = {
  numeric: "Number", percentage: "Percentage", milestones: "Milestones", checklist: "Checklist", time: "Time spent", habits: "Habit consistency",
};
export const PROGRESS_HELP: Record<ProgressType, string> = {
  numeric: "Count towards a target, like 5 of 12 books.",
  percentage: "Set the percentage yourself as you go.",
  milestones: "Moves as you complete milestones.",
  checklist: "Moves as you complete tasks.",
  time: "Log hours towards a target.",
  habits: "Shows how consistently you keep linked habits.",
};

export const num = (n: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(n);
const clamp = (n: number) => Math.max(0, Math.min(100, n));
/** Never round up to 100 before the target is really reached. */
const pct = (value: number, target: number) => {
  const raw = clamp((value / target) * 100);
  return raw < 100 ? Math.floor(raw + 1e-9) : 100;
};
export const byLogOrder = (a: ProgressLog, b: ProgressLog) =>
  a.log_date.localeCompare(b.log_date) || a.created_at.localeCompare(b.created_at);

export const goalTasks = (ws: Workspace, goalId: string): Task[] => {
  const ms = new Set(ws.milestones.filter((m) => m.goal_id === goalId).map((m) => m.id));
  return ws.tasks.filter((t) => t.goal_id === goalId || (t.milestone_id && ms.has(t.milestone_id)));
};
export const goalHabits = (ws: Workspace, goalId: string) => {
  const ms = new Set(ws.milestones.filter((m) => m.goal_id === goalId).map((m) => m.id));
  return ws.habits.filter((h) => h.goal_id === goalId || (h.milestone_id && ms.has(h.milestone_id)));
};

export function goalProgress(ws: Workspace, goal: Goal, today: ISODate, asOf: ISODate = today): Progress {
  const base = { type: goal.progress_type, over: 0, word: "complete" as const };
  const doneBy = (d: ISODate | null) => d !== null && d <= asOf;

  switch (goal.progress_type) {
    case "numeric":
    case "time": {
      const total = ws.progress_logs
        .filter((l) => l.goal_id === goal.id && l.kind === goal.progress_type && l.log_date <= asOf)
        .reduce((s, l) => s + l.amount, 0);
      const value = goal.progress_type === "time" ? total / 60 : total;
      const unit = goal.progress_type === "time" ? "hours" : goal.unit;
      if (!goal.target_value) return { ...base, percent: null, detail: `${num(value)} ${unit} logged, no target set`.replace("  ", " ") };
      return {
        ...base,
        percent: pct(value, goal.target_value),
        over: Math.max(0, value - goal.target_value),
        detail: `${num(value)} of ${num(goal.target_value)} ${unit}`.trim(),
      };
    }
    case "percentage": {
      const last = ws.progress_logs
        .filter((l) => l.goal_id === goal.id && l.kind === "percentage" && l.log_date <= asOf)
        .sort(byLogOrder)
        .at(-1);
      return { ...base, percent: clamp(Math.floor(last?.amount ?? 0)), detail: last ? "Set by you" : "No reading yet" };
    }
    case "milestones": {
      const all = ws.milestones.filter((m) => m.goal_id === goal.id);
      const done = all.filter((m) => doneBy(m.completed_on)).length;
      return { ...base, percent: all.length ? pct(done, all.length) : null, detail: all.length ? `${done} of ${all.length} milestones` : "No milestones yet" };
    }
    case "checklist": {
      const all = goalTasks(ws, goal.id);
      const done = all.filter((t) => doneBy(t.completed_on)).length;
      return { ...base, percent: all.length ? pct(done, all.length) : null, detail: all.length ? `${done} of ${all.length} tasks` : "No tasks yet" };
    }
    case "habits": {
      const habits = goalHabits(ws, goal.id);
      const units = habits.flatMap((h) => buildUnits(habitData(ws, h), asOf));
      const from = goal.start_date ?? addDays(asOf, -3650);
      return {
        ...base,
        word: "consistent",
        percent: consistency(units, from, asOf),
        detail: habits.length ? `${habits.length} linked ${habits.length === 1 ? "habit" : "habits"}` : "No linked habits yet",
      };
    }
  }
}

export const isOpenGoal = (g: Goal) => g.status !== "completed" && g.status !== "archived";
export const nextMilestone = (ws: Workspace, goalId: string) =>
  ws.milestones
    .filter((m) => m.goal_id === goalId && !m.completed_on)
    .sort((a, b) => (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999"))[0];
