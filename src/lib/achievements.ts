import { addDays, daysBetween, fmt, weekStart } from "./dates";
import { buildRuns, buildUnits, habitData, isScheduled } from "./habits";
import type { AchievementUnlock, ISODate, Workspace } from "./types";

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
    const d = habitData(ws, h);
    for (const l of d.logs.values()) if (l.completed && isScheduled(d, l.log_date)) days.add(l.log_date);
  }
  ws.tasks.forEach((t) => t.completed_on && days.add(t.completed_on));
  ws.milestones.forEach((m) => m.completed_on && days.add(m.completed_on));
  return new Set([...days].filter((d) => d <= today));
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    key: "first_blueprint", name: "First Blueprint", description: "Your year has a plan on paper.",
    requirement: "Connect a goal to a category on the Year Map.", target: 1, unit: "connected goal",
    measure: (ws) => {
      const g = ws.goals.find((x) => x.category_id);
      const c = g && ws.categories.find((x) => x.id === g.category_id);
      return { value: g ? 1 : 0, evidence: g ? `${g.title}, under ${c?.name}` : "" };
    },
  },
  {
    key: "first_step", name: "First Step", description: "The first piece is in place.",
    requirement: "Complete your first milestone.", target: 1, unit: "milestone",
    measure: (ws, today) => {
      const m = ws.milestones.filter((x) => x.completed_on && x.completed_on <= today).sort((a, b) => a.completed_on!.localeCompare(b.completed_on!))[0];
      return { value: m ? 1 : 0, evidence: m?.title ?? "" };
    },
  },
  {
    key: "consistency_builder", name: "Consistency Builder", description: "One habit, kept exactly as planned.",
    requirement: "Keep one habit on schedule for 21 days without a miss, over at least 3 sessions.", target: 21, unit: "days on schedule",
    measure: (ws, today) => {
      let value = 0;
      let evidence = "";
      for (const h of ws.habits)
        for (const r of buildRuns(buildUnits(habitData(ws, h), today)).runs) {
          const span = daysBetween(r.start, r.end < today ? r.end : today) + 1;
          // Fewer than three sessions can't prove consistency, however far apart they are.
          const credit = r.length >= 3 ? span : Math.min(span, 20);
          if (credit > value) {
            value = credit;
            evidence = `${h.name}, ${fmt(r.start, "d MMM")} to ${fmt(r.end < today ? r.end : today, "d MMM yyyy")}`;
          }
        }
      return { value, evidence };
    },
  },
  {
    key: "momentum", name: "Momentum", description: "Steady work, week after week.",
    requirement: "Complete planned work on at least 3 days a week, 4 weeks in a row.", target: 4, unit: "weeks in a row",
    measure: (ws, today) => {
      const weeks = new Map<ISODate, number>();
      for (const d of plannedDays(ws, today)) weeks.set(weekStart(d), (weeks.get(weekStart(d)) ?? 0) + 1);
      let best = 0, run = 0, bestEnd = "", prev = "";
      for (const w of [...weeks].filter(([, n]) => n >= 3).map(([w]) => w).sort()) {
        run = prev && addDays(prev, 7) === w ? run + 1 : 1;
        prev = w;
        if (run > best) { best = run; bestEnd = w; }
      }
      return { value: best, evidence: best ? `${best} weeks, up to the week of ${fmt(bestEnd)}` : "" };
    },
  },
  {
    key: "project_finisher", name: "Project Finisher", description: "Built, checked and signed off.",
    requirement: "Complete a project.", target: 1, unit: "project",
    measure: (ws, today) => {
      const p = ws.milestones.find((x) => x.kind === "project" && x.completed_on && x.completed_on <= today);
      return { value: p ? 1 : 0, evidence: p?.title ?? "" };
    },
  },
  {
    key: "year_in_motion", name: "Year in Motion", description: "Work on site through the seasons.",
    requirement: "Record activity on at least 4 days in each of 6 different months.", target: 6, unit: "active months",
    measure: (ws, today) => {
      const months = new Map<string, number>();
      for (const d of activityByDay(ws).keys()) if (d <= today) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
      const active = [...months].filter(([, n]) => n >= 4).map(([m]) => m).sort();
      return { value: active.length, evidence: active.map((m) => fmt(`${m}-01`, "MMM yyyy")).join(", ") };
    },
  },
];

/** Awards the records justify that haven't been stamped yet. Existing awards are never taken away. */
export function newUnlocks(ws: Workspace, today: ISODate): Omit<AchievementUnlock, "id">[] {
  const have = new Set(ws.achievement_unlocks.map((a) => a.key));
  return ACHIEVEMENTS.filter((a) => !have.has(a.key)).flatMap((a) => {
    const m = a.measure(ws, today);
    return m.value >= a.target ? [{ key: a.key, unlocked_on: today, evidence: m.evidence }] : [];
  });
}
