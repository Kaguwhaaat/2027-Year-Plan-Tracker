import { ACHIEVEMENTS, activityByDay, newUnlocks } from "./achievements";
import { addDays, daysBetween, fmt, weekStart } from "./dates";
import { buildRuns, countUnits, habitRecord, scheduleOn, type Unit } from "./habits";
import { categoryOf, goalOf } from "./hierarchy";
import { goalProgress, goalTasks, num } from "./progress";
import type { AchievementUnlock, Goal, Habit, ISODate, Workspace } from "./types";

/**
 * Every number behind the awards made from a person's own plan. Change one here and the rule, wording and badge follow.
 * A changed number is a new award: ones already earned under the old number stay.
 */
export const PERSONAL_RULES = {
  goal: {
    marks: [25, 50, 75],
    /** With fewer milestones or tasks than this, one tick would jump several marks at once. */
    minParts: 4,
  },
  habit: {
    sessionsInARow: [7, 30, 100], weeksInARow: [4, 12, 26], sessions: [10, 50, 100, 250],
    /** A best run counts as beaten only when it was at least this long. */
    record: { sessions: 5, weeks: 3 },
    /** Back after missing planned sessions and staying away this long, then keeping it up. */
    comeback: { daysAway: 7, sessions: 3, weeks: 2 },
  },
  plan: { goals: [1, 3, 5, 10], projects: [3, 5, 10], milestones: [5, 10, 25, 50], tasks: [10, 50, 100, 250], onTime: [5, 10, 25, 50] },
  numbers: {
    hours: [10, 50, 100, 250, 500], days: [10, 50, 100, 200, 300],
    recordWeek: { weeksBefore: 4 },
    balance: { minCategories: 3 },
  },
};
export type PersonalRules = typeof PERSONAL_RULES;

export const GROUPS = { goal: "Goals", habit: "Habits", plan: "Plans", numbers: "Numbers" } as const;
export type AwardGroup = keyof typeof GROUPS;

export interface Award {
  key: string;
  name: string;
  requirement: string;
  /** Short enough to sit beside a progress bar: "19 of 30 in a row". */
  progress: string;
  value: number;
  target: number;
  evidence: string;
  group: AwardGroup;
  /** Awards with the same card sit together, in rows. */
  card: string;
  title: string;
  href?: string;
  row: string;
  /** Archived or finished with: what was earned stays, but nothing more is asked for. */
  closed: boolean;
}
type Draft = Pick<Award, "key" | "name" | "requirement" | "value" | "target" | "evidence" | "row"> & { progress?: string };

/** Ids are uuids, so this always fits the database's limit of 60 letters, digits and underscores. */
const slug = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, "");
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const upTo = (dates: (ISODate | null)[], today: ISODate) => dates.filter((d): d is ISODate => d !== null && d <= today).sort();

/** One award per step, each dated by the record that reached it. */
function steps(list: number[], dates: ISODate[], make: (n: number) => Pick<Draft, "key" | "name" | "requirement" | "row"> & { unit: string }): Draft[] {
  return list.map((n) => {
    const { unit, ...rest } = make(n);
    return { ...rest, target: n, value: dates.length, progress: `${Math.min(n, dates.length)} of ${n} ${unit}`, evidence: dates.length >= n ? `Reached ${fmt(dates[n - 1])}` : "" };
  });
}

const MARK_NAME: Record<number, string> = { 25: "A quarter built", 50: "Halfway", 75: "Three quarters up" };
function goalAwards(ws: Workspace, g: Goal, today: ISODate, r: PersonalRules["goal"]): Draft[] {
  const id = slug(g.id);
  const done = g.completed_on && g.completed_on <= today ? g.completed_on : null;
  const parts = g.progress_type === "milestones" ? ws.milestones.filter((m) => m.goal_id === g.id).length
    : g.progress_type === "checklist" ? goalTasks(ws, g.id).length : r.minParts;
  const p = goalProgress(ws, g, today);
  const percent = p.percent ?? 0;
  // Habit goals show consistency, which goes up and down. That isn't a share of the goal built.
  const marks = g.progress_type === "habits" || parts < r.minParts || (!g.target_value && (g.progress_type === "numeric" || g.progress_type === "time")) ? [] : r.marks;
  return [
    ...marks.map((m): Draft => ({
      key: `goal_${m}_${id}`, name: `${MARK_NAME[m] ?? `${m}% built`}: ${g.title}`, requirement: `Reach ${m}% of this goal.`, row: "Progress",
      value: percent, target: m, progress: `${Math.min(percent, m)}% of ${m}%`, evidence: g.progress_type === "percentage" ? `${percent}%, set by you` : p.detail,
    })),
    { key: `goal_done_${id}`, name: `Finished: ${g.title}`, requirement: "Mark this goal complete.", row: "Progress", value: done ? 1 : 0, target: 1, progress: "Not complete yet", evidence: done ? `Completed ${fmt(done)}` : "" },
  ];
}

/** The first return after missed sessions and a long enough time away, and how far it has got. */
function comeback(units: Unit[], r: PersonalRules["habit"]["comeback"]) {
  let last: Unit | null = null, missed = false, away = 0, run = 0, from = "";
  let best = { value: 0, target: r.sessions, evidence: "" };
  let waiting = false;
  for (const u of units) {
    if (u.state === "missed") { missed = true; run = 0; waiting = false; }
    if (u.state !== "done") continue;
    if (last && missed) {
      away = daysBetween(last.end, u.start) - 1;
      waiting = away >= r.daysAway;
      from = u.start;
      run = 0;
    }
    missed = false;
    last = u;
    if (!waiting) continue;
    run++;
    const target = u.kind === "week" ? r.weeks : r.sessions;
    best = { value: run, target, evidence: `Back on ${fmt(from)} after ${plural(away, "day")} away` };
    if (run >= target) return best;
  }
  return { ...best, value: waiting ? best.value : 0 };
}

function habitAwards(ws: Workspace, h: Habit, today: ISODate, r: PersonalRules["habit"]): Draft[] {
  const id = slug(h.id);
  const { data: d, units } = habitRecord(ws, h, today);
  const { runs } = buildRuns(units);
  const out: Draft[] = [];

  const now = (scheduleOn(d, today) ?? d.schedules.at(-1))?.frequency === "weekly_target" ? "week" : "day";
  for (const kind of ["day", "week"] as const) {
    const mine = runs.filter((x) => x.kind === kind);
    const longest = Math.max(0, ...mine.map((x) => x.length));
    const unit = kind === "week" ? "weeks in a row" : "in a row";
    for (const n of kind === "week" ? r.weeksInARow : r.sessionsInARow) {
      if (kind !== now && longest < n) continue; // only what the current schedule can still earn is offered
      const run = mine.find((x) => x.length >= n);
      out.push({
        key: `habit_${kind === "week" ? "weeks" : "row"}_${n}_${id}`, name: `${n} ${unit}: ${h.name}`, row: kind === "week" ? "Weeks in a row" : "In a row",
        requirement: kind === "week" ? `Meet this habit's weekly target ${n} weeks in a row.` : `Keep ${n} planned sessions in a row.`,
        value: longest, target: n, progress: `Best so far: ${longest} of ${n} ${unit}`, evidence: run ? `The run that began ${fmt(run.start)}` : "",
      });
    }
    // Each beaten best is its own award. Only ones that happened are listed, so there is nothing to lose.
    let best = 0;
    for (const x of mine) {
      const min = kind === "week" ? r.record.weeks : r.record.sessions;
      if (best >= min && x.length > best)
        out.push({ key: `habit_best_${best}_${id}`, name: `New best run: ${h.name}`, requirement: "Beat your own longest run.", row: "Records", value: 1, target: 1, evidence: `Passed your old best of ${countUnits(best, kind)}, in the run that began ${fmt(x.start)}` });
      best = Math.max(best, x.length);
    }
  }

  const sessions = upTo([...d.logs.values()].map((l) => (l.completed ? l.log_date : null)), today);
  out.push(...steps(r.sessions, sessions, (n) => ({ key: `habit_total_${n}_${id}`, name: `${n} sessions: ${h.name}`, requirement: `Finish ${n} sessions of this habit.`, row: "Sessions", unit: "sessions" })));

  const back = comeback(units, r.comeback);
  if (back.value > 0) out.push({
    key: `habit_back_${id}`, name: `Comeback: ${h.name}`, requirement: `Return after at least ${r.comeback.daysAway} days away and keep ${back.target === 1 ? "going" : `${back.target} in a row`}.`,
    row: "Records", ...back, progress: `${back.value} of ${back.target} since you came back`,
  });
  return out;
}

function planAwards(ws: Workspace, today: ISODate, r: PersonalRules["plan"]): (Draft & { card: string; title: string })[] {
  const done = (list: { completed_on: ISODate | null }[]) => upTo(list.map((x) => x.completed_on), today);
  const onTime = upTo([
    ...ws.goals.map((g) => [g.completed_on, g.target_date]), ...ws.milestones.map((m) => [m.completed_on, m.target_date]), ...ws.tasks.map((t) => [t.completed_on, t.due_date]),
  ].map(([at, due]) => (at && due && at <= due ? at : null)), today);
  const series = (card: string, title: string, list: number[], dates: ISODate[], one: string, many: string, ask: (n: number) => string) =>
    steps(list, dates, (n) => ({ key: `plan_${card}_${n}`, name: `${plural(n, one, many)}`, requirement: ask(n), row: title, unit: n === 1 ? one : many })).map((a) => ({ ...a, card: `plan:${card}`, title }));
  return [
    ...series("goals", "Goals finished", r.goals, done(ws.goals), "goal finished", "goals finished", (n) => `Complete ${plural(n, "goal")}.`),
    ...series("projects", "Projects finished", r.projects, done(ws.milestones.filter((m) => m.kind === "project")), "project finished", "projects finished", (n) => `Complete ${plural(n, "project")}.`),
    ...series("milestones", "Milestones reached", r.milestones, done(ws.milestones), "milestone reached", "milestones reached", (n) => `Complete ${plural(n, "milestone")}.`),
    ...series("tasks", "Tasks done", r.tasks, done(ws.tasks), "task done", "tasks done", (n) => `Complete ${plural(n, "task")}.`),
    ...series("ontime", "Deadlines met", r.onTime, onTime, "deadline met", "deadlines met", (n) => `Finish ${plural(n, "goal, milestone or task", "goals, milestones or tasks")} on or before the date you set.`),
  ];
}

function numberAwards(ws: Workspace, today: ISODate, r: PersonalRules["numbers"]): (Draft & { card: string; title: string })[] {
  const activity = new Map([...activityByDay(ws)].filter(([d]) => d <= today));
  const days = [...activity.keys()].sort();

  const logs = ws.progress_logs.filter((l) => l.kind === "time" && l.log_date <= today).sort((a, b) => a.log_date.localeCompare(b.log_date));
  const minutes = logs.reduce((n, l) => n + l.amount, 0);
  const hours = Math.floor((minutes / 60) * 10) / 10;
  const reached = (n: number) => { let sum = 0; return logs.find((l) => (sum += l.amount) >= n * 60)?.log_date; };

  // Finished weeks only, so the figure on the award is the week's final one. At most one a month.
  const weeks = new Map<ISODate, number>();
  for (const [d, n] of activity) weeks.set(weekStart(d), (weeks.get(weekStart(d)) ?? 0) + n);
  const records: (Draft & { card: string; title: string })[] = [];
  const months = new Set<string>();
  let best = 0, seen = 0;
  for (const [w, n] of [...weeks].filter(([w]) => addDays(w, 6) < today).sort(([a], [b]) => a.localeCompare(b))) {
    const month = w.slice(0, 7);
    if (seen >= r.recordWeek.weeksBefore && n > best && !months.has(month)) {
      months.add(month);
      records.push({ key: `numbers_week_${month.replace("-", "")}`, name: `Record week: ${fmt(w, "MMMM yyyy")}`, requirement: "Get more done in a week than in any week before it.", row: "Record weeks", value: 1, target: 1, evidence: `${plural(n, "thing")} done in the week of ${fmt(w)}, up from ${best}`, card: "numbers:week", title: "Record weeks" });
    }
    best = Math.max(best, n);
    seen++;
  }

  const worked = new Map<string, Set<string>>();
  const add = (d: ISODate | null, goal: Goal | undefined) => {
    const c = d && d <= today && categoryOf(ws, goal);
    if (d && c) worked.set(d.slice(0, 7), (worked.get(d.slice(0, 7)) ?? new Set()).add(c.id));
  };
  const goals = new Map(ws.goals.map((g) => [g.id, g])), habitGoal = new Map(ws.habits.map((h) => [h.id, goalOf(ws, h)]));
  ws.habit_logs.forEach((l) => l.completed && add(l.log_date, habitGoal.get(l.habit_id)));
  ws.progress_logs.forEach((l) => add(l.log_date, goals.get(l.goal_id)));
  ws.goals.forEach((g) => add(g.completed_on, g));
  [...ws.tasks, ...ws.milestones].forEach((x) => add(x.completed_on, goalOf(ws, x)));
  const need = Math.max(r.balance.minCategories, ws.categories.length);
  const [month, most] = [...worked].sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b))[0] ?? ["", new Set()];

  return [
    ...r.hours.map((n) => ({ key: `numbers_hours_${n}`, name: `${n} hours logged`, requirement: `Log ${n} hours towards your goals.`, row: "Hours logged", value: hours, target: n, progress: `${num(Math.min(n, hours))} of ${n} hours`, evidence: reached(n) ? `Reached ${fmt(reached(n)!)}` : "", card: "numbers:hours", title: "Hours logged" })),
    ...steps(r.days, days, (n) => ({ key: `numbers_days_${n}`, name: `${n} days on site`, requirement: `Record something on ${n} different days.`, row: "Active days", unit: "active days" })).map((a) => ({ ...a, card: "numbers:days", title: "Active days" })),
    { key: "numbers_balance", name: "Every side of the year", requirement: ws.categories.length >= r.balance.minCategories ? `Do something in all ${need} of your categories in the same month.` : `Have at least ${need} categories and do something in each of them in the same month.`, row: "Balance", value: most.size, target: need, progress: `Best month: ${most.size} of ${need} categories`, evidence: month ? `${need} categories in ${fmt(`${month}-01`, "MMMM yyyy")}` : "", card: "numbers:balance", title: "Balance" },
    ...records,
  ];
}

/** Every award this plan can earn, earned or not. Nothing here is made up: no goal or habit, no award for it. */
export function personalAwards(ws: Workspace, today: ISODate, r: PersonalRules = PERSONAL_RULES): Award[] {
  const finish = (list: Draft[], extra: Pick<Award, "group" | "card" | "title" | "href" | "closed">): Award[] => list.map((a) => ({ progress: "", ...a, ...extra }));
  return [
    ...ws.goals.flatMap((g) => finish(goalAwards(ws, g, today, r.goal), { group: "goal", card: `goal:${g.id}`, title: g.title, href: `/goals/${g.id}`, closed: g.status === "completed" || g.status === "archived" })),
    ...ws.habits.flatMap((h) => finish(habitAwards(ws, h, today, r.habit), { group: "habit", card: `habit:${h.id}`, title: h.name, href: "/tracker", closed: h.status === "archived" || Boolean(h.end_date && h.end_date < today) })),
    ...planAwards(ws, today, r.plan).map((a): Award => ({ progress: "", ...a, group: "plan", closed: false })),
    ...numberAwards(ws, today, r.numbers).map((a): Award => ({ progress: "", ...a, group: "numbers", closed: false })),
  ];
}

/** Cut by whole characters, because half an emoji can't be saved. */
const clip = (s: string, n: number) => [...s].slice(0, n).join("");

/** Everything the records justify that isn't stamped yet. The first line of a personal award is its name, so it outlives the goal it came from. */
export function allNewUnlocks(ws: Workspace, today: ISODate, awards = personalAwards(ws, today)): Omit<AchievementUnlock, "id">[] {
  const have = new Set(ws.achievement_unlocks.map((u) => u.key));
  const fresh = new Map(awards.filter((a) => a.value >= a.target && !have.has(a.key)).map((a) => [a.key, { key: a.key, unlocked_on: today, evidence: clip(`${a.name}\n${a.evidence}`, 1000) }]));
  return [...newUnlocks(ws, today), ...fresh.values()];
}

/** What an earned award says. It keeps the name it was given, even if the goal is renamed or deleted later. */
export function readUnlock(u: Pick<AchievementUnlock, "key" | "evidence">): { name: string; detail: string } {
  const fixed = ACHIEVEMENTS.find((a) => a.key === u.key);
  if (fixed) return { name: fixed.name, detail: u.evidence };
  const [name, ...rest] = u.evidence.split("\n");
  return { name, detail: rest.join("\n") };
}

/** Biggest first, for places with room for only a few: certificates, finished goals, then everything else. */
const RANK = [/^goal_done/, /^plan_goals/, /^plan_projects/, /^habit_(row|weeks)/, /^habit_(best|back)/, /^numbers/, /^goal/, /^plan/];
export const awardRank = (key: string) => {
  if (ACHIEVEMENTS.some((a) => a.key === key)) return -1;
  const i = RANK.findIndex((x) => x.test(key));
  return i < 0 ? RANK.length : i;
};

/** The unearned awards closest to being earned, one from each card. Only work already begun counts as close. */
export function withinReach(awards: Award[], have: Set<string>, n: number): Award[] {
  const seen = new Set<string>();
  return awards.filter((a) => !a.closed && !have.has(a.key) && a.value > 0 && a.value < a.target)
    .sort((a, b) => b.value / b.target - a.value / a.target || a.key.localeCompare(b.key))
    .filter((a) => !seen.has(a.card) && seen.add(a.card)).slice(0, n);
}

/** What a badge shows: its family decides the shape, and its number or mark goes in the middle. */
export function badge(key: string): { family: string; label: string } {
  const [group, kind, step] = key.split("_");
  if (group === "goal") return { family: "goal", label: kind === "done" ? "" : `${kind}%` };
  return { family: `${group}_${kind}`, label: kind === "best" || kind === "week" || !/^\d{1,3}$/.test(step ?? "") ? "" : step };
}
