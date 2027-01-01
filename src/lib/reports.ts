import { activityByDay } from "./achievements";
import { addDays, fmt, minDate, todayIn } from "./dates";
import { buildRuns, type Unit, type UnitKind } from "./habits";
import { categoryBreakdown, monthEnd, monthStats, NO_FILTERS, periodStats, progressOn, recordedYears, unitMap, weekdayTotals, weeklyNumbers, windowConsistency, yearMonths, type CategoryRow, type PeriodStats } from "./numbers";
import { awardRank, readUnlock } from "./personal-awards";
import { newestFirst } from "./reflections";
import type { Goal, Habit, ISODate, Milestone, Workspace } from "./types";

/* Which month or year ---------------------------------------------------------- */
export interface Period {
  kind: "month" | "year";
  key: string; // yyyy-MM or yyyy
  from: ISODate;
  /** The last day of the period, or today while it is still running. */
  to: ISODate;
  end: ISODate;
  label: string;
  state: "future" | "so far" | "complete";
}
export function periodOf(key: string, today: ISODate): Period {
  const kind = key.length === 4 ? "year" : "month";
  const from = kind === "year" ? `${key}-01-01` : `${key}-01`;
  const end = kind === "year" ? `${key}-12-31` : monthEnd(key);
  return { kind, key, from, to: minDate(end, today), end, label: kind === "year" ? key : fmt(from, "MMMM yyyy"), state: from > today ? "future" : end >= today ? "so far" : "complete" };
}
/** Reads the period from the address. Anything unrecognised means this month. */
export const readPeriod = (s: string | null, today: ISODate) => (s && /^20\d\d(-(0[1-9]|1[0-2]))?$/.test(s) ? s : today.slice(0, 7));
/** The year to open first: this one if it has records, otherwise the plan's year. */
export function defaultYear(ws: Workspace, today: ISODate): string {
  const years = recordedYears(ws, today), now = Number(today.slice(0, 4));
  return String(years.includes(now) ? now : years.at(-1));
}

/* The report --------------------------------------------------------------------- */
/** Recorded: a plain count or sum of things you entered. Calculated: worked out from them by a rule. */
export type Source = "Recorded" | "Calculated";
export interface HabitLine { habit: Habit; sessions: number; consistency: number | null; streak: number; kind: UnitKind }
export interface Report {
  period: Period;
  stats: PeriodStats;
  goalsAdded: Goal[];
  goalsCompleted: Goal[];
  milestones: Milestone[];
  habits: HabitLine[];
  /** The longest run inside the period. Runs in days and in weeks can't be ranked against each other, so both are kept. */
  streaks: HabitLine[];
  busiest: { date: ISODate; count: number; ties: number } | null;
  weekdays: { label: string; value: number }[];
  /** Weeks of a month or months of a year. Null means it hasn't come yet. */
  activity: { label: string; value: number | null }[];
  categories: CategoryRow[];
  moved: { goal: Goal; before: number | null; after: number }[];
  awards: { key: string; name: string; date: ISODate; evidence: string }[];
  empty: boolean;
}

/** Sessions judged inside the window, by the same rule as consistency: a week counts where it ends. */
const unitsIn = (units: Unit[], p: Period, today: ISODate) => units.filter((u) => u.end >= p.from && (p.to >= today ? u.start <= p.to : u.end <= p.to));

export function buildReport(ws: Workspace, p: Period, today: ISODate): Report {
  const units = unitMap(ws, today);
  const inside = (d: ISODate | null | undefined) => Boolean(d && d >= p.from && d <= p.to);
  const byDate = <T>(list: T[], at: (x: T) => ISODate | null) => list.filter((x) => inside(at(x))).sort((a, b) => at(a)!.localeCompare(at(b)!));
  const stats = periodStats(ws, units, p.from, p.to, today);

  const habits = ws.habits.map((habit): HabitLine => {
    const mine = unitsIn(units.get(habit.id) ?? [], p, today);
    const best = buildRuns(mine).runs.sort((a, b) => b.length - a.length)[0];
    return {
      habit, sessions: ws.habit_logs.filter((l) => l.habit_id === habit.id && l.completed && inside(l.log_date)).length,
      consistency: windowConsistency(units.get(habit.id) ?? [], p.from, p.to, today), streak: best?.length ?? 0, kind: best?.kind ?? "day",
    };
  }).filter((h) => h.sessions > 0 || h.consistency !== null).sort((a, b) => b.sessions - a.sessions || a.habit.name.localeCompare(b.habit.name));
  const longest = (kind: UnitKind) => habits.filter((h) => h.kind === kind && h.streak > 1).sort((a, b) => b.streak - a.streak).slice(0, 1);

  const days = [...activityByDay(ws)].filter(([d]) => inside(d)).sort(([a], [b]) => a.localeCompare(b));
  const top = Math.max(0, ...days.map(([, n]) => n));
  const busy = days.filter(([, n]) => n === top);

  const goalsAdded = byDate(ws.goals, (g) => todayIn(ws.profile.timezone, new Date(g.created_at)));
  const awards = byDate(ws.achievement_unlocks, (a) => a.unlocked_on).sort((a, b) => awardRank(a.key) - awardRank(b.key) || a.unlocked_on.localeCompare(b.unlocked_on))
    .map((a) => ({ key: a.key, date: a.unlocked_on, name: readUnlock(a).name, evidence: readUnlock(a).detail }));
  return {
    period: p, stats, goalsAdded, awards, habits,
    goalsCompleted: byDate(ws.goals, (g) => g.completed_on),
    milestones: byDate(ws.milestones, (m) => m.completed_on),
    streaks: [...longest("day"), ...longest("week")],
    busiest: top > 1 ? { date: busy[0][0], count: top, ties: busy.length } : null,
    weekdays: weekdayTotals(ws, p.from, p.to),
    activity: p.kind === "year"
      ? yearMonths(Number(p.key)).map((m) => ({ label: fmt(`${m}-01`, "MMM"), value: monthStats(ws, units, m, today)?.things ?? null }))
      : weeklyNumbers(ws, units, p.from, p.to, today).map((w) => ({ label: w.label, value: w.things })),
    categories: categoryBreakdown(ws, NO_FILTERS, units, p.from, p.to, today).filter((c) => c.stats.things > 0).sort((a, b) => b.stats.things - a.stats.things),
    moved: ws.goals.flatMap((goal) => {
      const before = progressOn(ws, goal, units, addDays(p.from, -1), today), after = progressOn(ws, goal, units, p.to, today);
      return after === null || before === after ? [] : [{ goal, before, after }];
    }).sort((a, b) => b.after - (b.before ?? 0) - (a.after - (a.before ?? 0))),
    empty: !stats.things && stats.consistency === null && !goalsAdded.length && !awards.length,
  };
}

/* Reflections: offered, never included until ticked -------------------------------- */
export interface ReportNote { id: string; date: string; heading: string; body: string }
export function reportNotes(ws: Workspace, p: Period): ReportNote[] {
  const reviews = ws.reflections.filter((r) => `${r.month}-01` >= p.from && `${r.month}-01` <= p.end && (r.built || r.learned || r.next))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((r) => ({
      id: r.id, date: fmt(`${r.month}-01`, "MMMM yyyy"), heading: "Monthly review",
      body: [["Built", r.built], ["Learned", r.learned], ["Next", r.next]].filter(([, t]) => t).map(([k, t]) => `${k}: ${t}`).join("\n\n"),
    }));
  const notes = ws.notes.filter((n) => n.note_date >= p.from && n.note_date <= p.end).sort(newestFirst).reverse()
    .map((n) => ({ id: n.id, date: fmt(n.note_date, "d MMM yyyy"), heading: n.prompt, body: n.body }));
  return [...reviews, ...notes];
}

/* The story ------------------------------------------------------------------------- */
/** A question with one right answer. The other choices are real too: they came next in the same list. */
export interface Guess { question: string; options: { id: string; label: string }[]; answer: string }
const CHOICES = 4;
/** Nothing is asked when there is only one choice, or when the top two are level. */
export function storyGuess(r: Report, key: SlideKey): Guess | null {
  const word = r.period.kind === "year" ? "month" : "week";
  const [question, list] = ((): [string, { id: string; label: string; value: number }[]] => {
    if (key === "habits") return ["Which habit did you keep most?", r.habits.map((h) => ({ id: h.habit.id, label: h.habit.name, value: h.sessions }))];
    if (key === "categories") return ["Where did most of the work go?", r.categories.map((c) => ({ id: c.id, label: c.name, value: c.stats.things }))];
    if (key === "activity") return [`Which ${word} was your fullest?`, r.activity.map((a, i) => ({ id: String(i), label: word === "week" ? `The week from ${a.label}` : fmt(`${r.period.key}-${String(i + 1).padStart(2, "0")}-01`, "MMMM"), value: a.value ?? 0 }))];
    return ["", []];
  })();
  const ranked = list.filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  if (ranked.length < 2 || ranked[0].value === ranked[1].value) return null;
  const top = ranked.slice(0, CHOICES);
  // Back in a neutral order, so the place in the list gives nothing away.
  const options = key === "activity" ? top.sort((a, b) => Number(a.id) - Number(b.id)) : top.sort((a, b) => a.label.localeCompare(b.label));
  return { question, options: options.map(({ id, label }) => ({ id, label })), answer: ranked[0].id };
}
/** What to say after a guess. An empty choice means they asked to be shown, so nothing is said. */
export function verdict(g: Guess, choice: string): string | null {
  const label = (id: string) => g.options.find((o) => o.id === id)?.label;
  if (!label(choice)) return null;
  return choice === g.answer ? "You guessed it." : `Not quite. You said "${label(choice)}", but it was "${label(g.answer)}".`;
}

export type SlideKey = "cover" | "things" | "activity" | "habits" | "streak" | "busiest" | "finished" | "categories" | "hours" | "moved" | "awards" | "words" | "summary";
/** A slide exists only when there is something true to put on it. */
export function storySlides(r: Report, notes: number): SlideKey[] {
  const has: [SlideKey, boolean][] = [
    ["cover", true], ["things", r.stats.things > 0], ["activity", r.activity.filter((a) => a.value).length > 1], ["habits", r.habits.some((h) => h.sessions > 0)],
    ["streak", r.streaks.length > 0], ["busiest", r.busiest !== null], ["finished", r.milestones.length + r.goalsCompleted.length > 0],
    ["categories", r.categories.length > 1], ["hours", r.stats.hours > 0], ["moved", r.moved.length > 0], ["awards", r.awards.length > 0], ["words", notes > 0], ["summary", true],
  ];
  return has.filter(([, yes]) => yes).map(([k]) => k);
}
