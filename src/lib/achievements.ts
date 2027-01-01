import { addDays, daysBetween, fmt, weekStart } from "./dates";
import { buildRuns, habitRecord, isScheduled } from "./habits";
import type { AchievementUnlock, Goal, ISODate, Milestone, Workspace } from "./types";

/**
 * Every number behind the six awards. Change one here and the rule, the progress bar and the wording all follow.
 * Lowering a number can unlock an award from work already recorded. Raising one never takes an award away.
 */
export const ACHIEVEMENT_RULES = {
  first_blueprint: { goals: 1 },
  first_step: { milestones: 1 },
  /** Fewer sessions than `minSessions` can't prove consistency, however far apart they are. */
  consistency_builder: { days: 21, minSessions: 3 },
  momentum: { weeks: 4, daysPerWeek: 3 },
  project_finisher: { projects: 1 },
  year_in_motion: { months: 6, daysPerMonth: 4 },
};
export type AchievementRules = typeof ACHIEVEMENT_RULES;

/** Days with real recorded work: finished sessions, tasks, milestones, goals, or logged progress. */
export function activityByDay(ws: Workspace): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  const add = (d: ISODate | null) => d && m.set(d, (m.get(d) ?? 0) + 1);
  ws.habit_logs.forEach((l) => l.completed && add(l.log_date));
  ws.progress_logs.forEach((l) => add(l.log_date));
  ws.tasks.forEach((t) => add(t.completed_on));
  ws.milestones.forEach((x) => add(x.completed_on));
  ws.goals.forEach((g) => add(g.completed_on));
  return m;
}

export interface AchievementDef {
  key: string;
  name: string;
  description: string;
  requirement: string;
  target: number;
  unit: string;
  measure: (ws: Workspace, today: ISODate) => { value: number; evidence: string };
}

/** Planned work only: sessions on scheduled days, plus tasks and milestones. */
function plannedDays(ws: Workspace, today: ISODate): Set<ISODate> {
  const days = new Set<ISODate>();
  for (const h of ws.habits) {
    const d = habitRecord(ws, h, today).data;
    for (const l of d.logs.values()) if (l.completed && isScheduled(d, l.log_date)) days.add(l.log_date);
  }
  ws.tasks.forEach((t) => t.completed_on && days.add(t.completed_on));
  ws.milestones.forEach((m) => m.completed_on && days.add(m.completed_on));
  return new Set([...days].filter((d) => d <= today));
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const name = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
/** The earliest `need` finished items are the evidence. */
function finished(items: Milestone[], need: number, today: ISODate) {
  const done = items.filter((x) => x.completed_on && x.completed_on <= today).sort((a, b) => a.completed_on!.localeCompare(b.completed_on!));
  return { value: done.length, evidence: done.slice(0, need).map((x) => x.title).join(", ") };
}

export const buildAchievements = (r: AchievementRules): AchievementDef[] => [
  {
    key: "first_blueprint", name: "First Blueprint", description: "Your year has a plan on paper.",
    requirement: `Connect ${r.first_blueprint.goals === 1 ? "a goal" : `${r.first_blueprint.goals} goals`} to a category on the Year Map.`,
    target: r.first_blueprint.goals, unit: name(r.first_blueprint.goals, "connected goal"),
    measure: (ws) => {
      const goals = ws.goals.filter((x) => x.category_id);
      const under = (g: Goal) => `${g.title}, under ${ws.categories.find((x) => x.id === g.category_id)?.name}`;
      return { value: goals.length, evidence: goals.slice(0, r.first_blueprint.goals).map(under).join("; ") };
    },
  },
  {
    key: "first_step", name: "First Step", description: "The first piece is in place.",
    requirement: r.first_step.milestones === 1 ? "Complete your first milestone." : `Complete ${r.first_step.milestones} milestones.`,
    target: r.first_step.milestones, unit: name(r.first_step.milestones, "milestone"),
    measure: (ws, today) => finished(ws.milestones, r.first_step.milestones, today),
  },
  {
    key: "consistency_builder", name: "Consistency Builder", description: "One habit, kept exactly as planned.",
    requirement: `Keep one habit on schedule for ${count(r.consistency_builder.days, "day")} without a miss, over at least ${count(r.consistency_builder.minSessions, "session")}.`,
    target: r.consistency_builder.days, unit: `${name(r.consistency_builder.days, "day")} on schedule`,
    measure: (ws, today) => {
      let value = 0;
      let evidence = "";
      for (const h of ws.habits)
        for (const run of buildRuns(habitRecord(ws, h, today).units).runs) {
          const span = daysBetween(run.start, run.end < today ? run.end : today) + 1;
          const credit = run.length >= r.consistency_builder.minSessions ? span : Math.min(span, r.consistency_builder.days - 1);
          if (credit > value) {
            value = credit;
            evidence = `${h.name}, ${fmt(run.start, "d MMM")} to ${fmt(run.end < today ? run.end : today, "d MMM yyyy")}`;
          }
        }
      return { value, evidence };
    },
  },
  {
    key: "momentum", name: "Momentum", description: "Steady work, week after week.",
    requirement: `Complete planned work on at least ${count(r.momentum.daysPerWeek, "day")} a week, ${count(r.momentum.weeks, "week")} in a row.`,
    target: r.momentum.weeks, unit: `${name(r.momentum.weeks, "week")} in a row`,
    measure: (ws, today) => {
      const weeks = new Map<ISODate, number>();
      for (const d of plannedDays(ws, today)) weeks.set(weekStart(d), (weeks.get(weekStart(d)) ?? 0) + 1);
      let best = 0, run = 0, bestEnd = "", prev = "";
      for (const w of [...weeks].filter(([, n]) => n >= r.momentum.daysPerWeek).map(([w]) => w).sort()) {
        run = prev && addDays(prev, 7) === w ? run + 1 : 1;
        prev = w;
        if (run > best) { best = run; bestEnd = w; }
      }
      return { value: best, evidence: best ? `${count(best, "week")}, up to the week of ${fmt(bestEnd)}` : "" };
    },
  },
  {
    key: "project_finisher", name: "Project Finisher", description: "Built, checked and signed off.",
    requirement: `Complete ${r.project_finisher.projects === 1 ? "a project" : `${r.project_finisher.projects} projects`}.`,
    target: r.project_finisher.projects, unit: name(r.project_finisher.projects, "project"),
    measure: (ws, today) => finished(ws.milestones.filter((x) => x.kind === "project"), r.project_finisher.projects, today),
  },
  {
    key: "year_in_motion", name: "Year in Motion", description: "Work on site through the seasons.",
    requirement: `Record activity on at least ${count(r.year_in_motion.daysPerMonth, "day")} in each of ${count(r.year_in_motion.months, "different month")}.`,
    target: r.year_in_motion.months, unit: name(r.year_in_motion.months, "active month"),
    measure: (ws, today) => {
      const months = new Map<string, number>();
      for (const d of activityByDay(ws).keys()) if (d <= today) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
      const active = [...months].filter(([, n]) => n >= r.year_in_motion.daysPerMonth).map(([m]) => m).sort();
      return { value: active.length, evidence: active.map((m) => fmt(`${m}-01`, "MMM yyyy")).join(", ") };
    },
  },
];
export const ACHIEVEMENTS = buildAchievements(ACHIEVEMENT_RULES);

/** Awards the records justify that haven't been stamped yet. Existing awards are never taken away. */
export function newUnlocks(ws: Workspace, today: ISODate, awards = ACHIEVEMENTS): Omit<AchievementUnlock, "id">[] {
  const have = new Set(ws.achievement_unlocks.map((a) => a.key));
  return awards.filter((a) => !have.has(a.key)).flatMap((a) => {
    const m = a.measure(ws, today);
    return m.value >= a.target ? [{ key: a.key, unlocked_on: today, evidence: m.evidence.slice(0, 1000) }] : [];
  });
}
