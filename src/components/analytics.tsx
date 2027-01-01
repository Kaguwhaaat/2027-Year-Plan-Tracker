"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { z } from "@/lib/zod";
import { activityByDay } from "@/lib/achievements";
import { uid } from "@/lib/actions";
import { behind, goalPoints, goalRecords, recordsIn } from "@/lib/behind";
import { fmt, weekday } from "@/lib/dates";
import { describeSchedule, habitData, habitStats, scheduleOn } from "@/lib/habits";
import { categoryOf } from "@/lib/hierarchy";
import { hue } from "@/lib/theme";
import {
  categoryBreakdown, firstRecord, milestoneTimeline, NO_FILTERS, onlyHabit, periodStats, readFilters, resolveRange, scopeTo, tidyFilters, unitMap, weekdayTotals, weeklyNumbers, writeFilters,
  type DayState, type NumberFilters, type UnitMap,
} from "@/lib/numbers";
import { goalProgress, isOpenGoal, PROGRESS_LABEL } from "@/lib/progress";
import type { Goal, ISODate, Workspace } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { STATUS_LABEL } from "./forms/entity-forms";
import { MonthNav } from "./month-grid";
import { Filters } from "./numbers/filters";
import { Heatmap, HeatLegend } from "./numbers/heatmap";
import { Ledger, Plot } from "./numbers/plot";
import { Categories, Milestones, MonthOverview, YearOverview } from "./numbers/overviews";
import { Panes, type Pane } from "./panes";
import { AreaField, Button, ButtonLink, cx, Empty, Form, PageHeader, ProgressBar } from "./ui";

const PARTS = [["week", "By week"], ["goals", "Goals"], ["habits", "Habits"], ["categories", "Categories"], ["milestones", "Milestones"], ["month", "Month"], ["year", "Year"]] as const;

const onHash = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };

export function Analytics() {
  const { ws, today } = useWorkspace();
  const path = usePathname();
  const query = useSearchParams().toString();
  const f = useMemo(() => tidyFilters(ws, readFilters(new URLSearchParams(query))), [ws, query]);
  // Filters live in the address, so a reload or a bookmark keeps them. No server round trip is needed.
  const asked = useSearchParams().get("part"), hash = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  const at = PARTS.some(([id]) => id === asked) ? asked! : PARTS.some(([id]) => id === hash) ? hash : "week"; // older links used #month
  const go = (next: NumberFilters, part: string) => { const q = new URLSearchParams(writeFilters(next)); if (part !== "week") q.set("part", part); window.history.replaceState(null, "", `${path}${q.size ? `?${q}` : ""}`); };
  const setFilters = (next: NumberFilters) => go(next, at);
  const setAt = (part: string) => go(f, part);
  const span = useMemo(() => resolveRange(f, today), [f, today]);
  const { from, to } = span;
  const [pickedMonth, setMonth] = useState<ISODate | null>(null); // null follows today, even past midnight
  const [only, setOnly] = useState<DayState | null>(null);
  const thisMonth = `${today.slice(0, 7)}-01`;
  const month = pickedMonth ?? thisMonth;

  const units = useMemo(() => unitMap(ws, today), [ws, today]);
  const scoped = useMemo(() => scopeTo(ws, f), [ws, f]);
  const focus = useMemo(() => onlyHabit(scoped, f.habit), [scoped, f.habit]);
  const days = useMemo(() => activityByDay(focus), [focus]);
  const total = useMemo(() => periodStats(focus, units, from, to, today), [focus, units, from, to, today]);
  const weeks = useMemo(() => weeklyNumbers(focus, units, from, to, today), [focus, units, from, to, today]);
  const categories = useMemo(() => categoryBreakdown(ws, f, units, from, to, today), [ws, f, units, from, to, today]);
  const habits = useMemo(() => focus.habits.filter((h) => h.status !== "archived" || h.id === f.habit).map((h) => habitData(ws, h)), [ws, focus, f.habit]);
  const clear = <Button variant="outline" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button>;
  const noHabit = f.habit ? "The habit filter doesn't apply here." : undefined;

  const parts: Record<(typeof PARTS)[number][0], Pick<Pane, "title" | "action" | "body">> = {
    week: { title: "By week", body: <>
          <About how="Things done counts completed habit sessions, tasks, milestones and goals, plus each progress entry. Consistency is sessions done out of sessions due; paused days and sessions still open don't count. A first or last week cut short by your range counts only the days inside it." />
          {!total.things && total.consistency === null ? <Empty title="Nothing recorded in this range" action={<><ButtonLink href="/tracker">Open Daily Tracker</ButtonLink>{clear}</>}>Finish a task, tick off a habit or log some progress. You can also widen the dates or clear the filters.</Empty> : <>
            <p className="mb-3 text-lg"><strong>{total.things}</strong> {total.things === 1 ? "thing" : "things"} done on <strong>{total.activeDays}</strong> {total.activeDays === 1 ? "day" : "days"}.</p>
            <Weeks ws={focus} units={units} weeks={weeks} from={from} to={to} today={today} hoursNote={f.habit ? "Hours belong to goals, so the habit filter leaves none to show." : total.hours ? "" : "No time logged in this range. Goals measured by time add their hours here."} judged={total.consistency !== null} />
          </>}
    </> },
    goals: { title: "Goal progress", body: <>
          <About note={noHabit} how="Each goal uses its own yardstick, so these figures aren't comparable with one another. The list shows where goals stand today. The lines work out past progress against your plan as it is now, so adding a milestone or task today also lowers earlier points. A line starts at the goal's first record." />
          <GoalProgress ws={ws} scoped={scoped} units={units} from={from} to={to} today={today} clear={clear} />
    </> },
    habits: { title: "Habit consistency", body: <>
          <About how="A day counts as missed only if your schedule asked for it. Weekly targets are judged by the week, never by the day. Consistency is sessions done out of sessions due in this range. Streaks in the table cover all time." />
          {habits.length ? <>
            <HeatLegend only={only} onOnly={setOnly} />
            <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-6", weeks.length <= 13 ? "@4xl:grid-cols-2" : weeks.length <= 27 && "@6xl:grid-cols-2")}>{habits.map((d) => <Heatmap key={d.habit.id} d={d} only={only} units={units.get(d.habit.id) ?? []} from={from} to={to} today={today} startsOn={ws.profile.week_starts_on} />)}</div>
            <h3 className="mt-8 mb-2 text-lg font-bold">Habit records</h3>
            <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label="Habit records table"><table className="w-full min-w-2xl text-left">
              <thead><tr className="border-b-2 border-ink">{["Habit", "Current streak", "Longest", "Completed", "7 days", "30 days"].map((t, i) => <th key={t} scope="col" className={i ? "p-3 text-right" : "p-3"}>{t}</th>)}</tr></thead>
              <tbody>{habits.map((d) => { const h = d.habit; const s = habitStats(d, today); const u = s.kind === "week" ? "wk" : "";
                return <tr key={h.id} className="border-b border-line last:border-0"><th scope="row" className="p-3 font-semibold">{h.name}<span className="data block font-normal text-muted">{h.status === "paused" ? "Paused" : describeSchedule(scheduleOn(d, today))}</span></th>
                  {[`${s.current} ${u}`, `${s.longest} ${u}`, s.total, s.week === null ? "New" : `${s.week}%`, s.month === null ? "New" : `${s.month}%`].map((v, i) => <td key={i} className="data p-3 text-right">{v}</td>)}</tr>; })}</tbody>
            </table></div>
          </> : <Empty title="No habits to show" action={ws.habits.length ? clear : <ButtonLink href="/tracker">Open Daily Tracker</ButtonLink>}>{ws.habits.length ? "No habit matches these filters." : "Add a habit and its calendar appears here."}</Empty>}
    </> },
    categories: { title: "Category breakdown", body: <>
          <About how="Everything recorded in your date range, under the category its goal belongs to. Work with no goal, or a goal with no category, sits under No category. Goals complete is a count of goals, not an average of their percentages." />
          <Categories rows={categories} part={(category) => onlyHabit(scopeTo(ws, { category, goal: f.goal, type: f.type }), f.habit)} units={units} from={from} to={to} today={today} />
    </> },
    milestones: { title: "Milestone timeline", body: <>
          <About note={noHabit} how="Completed milestones appear if they were finished inside your date range. Overdue, upcoming and undated ones always appear." />
          <Milestones items={milestoneTimeline(scoped, from, to, today)} ws={ws} today={today} />
    </> },
    month: { title: "Monthly overview", action: <MonthNav month={month} onChange={(m) => setMonth(m === thisMonth ? null : m)} today={today} />, body: <>
          <About note="Uses the month you pick here, not the date range." how="The smaller figure is the month before. A weekly habit target counts in the month its week ends. Goals that moved compares each goal at the start and end of the month." />
          <MonthOverview key={month} ws={focus} goalsFrom={scoped} units={units} month={month} today={today} />
          <p className="mt-6"><Link href={`/reports?period=${month.slice(0, 7)}`} className="font-semibold underline underline-offset-4">Open the {fmt(month, "MMMM")} report</Link></p>
          <div className="mt-8"><Review key={month} month={month} /></div>
    </> },
    year: { title: "Year overview", body: <>
          <About note="Covers the whole year, not the date range." how="Compare months by one measure at a time. Each has its own unit, so they are never added together." />
          <YearOverview ws={focus} units={units} today={today} days={days} onMonth={(m) => { setMonth(m === thisMonth ? null : m); setAt("month"); }} />
    </> },
  };

  return (
    <>
      <PageHeader art="numbers" title="Progress / The Numbers" intro="Only what you record, never one blended score." />
      <Filters ws={ws} f={f} span={span} today={today} onChange={setFilters} />
      <Panes always label="Parts of The Numbers" at={at} onAt={setAt} panes={PARTS.map(([id, label]) => ({ id, label, ...parts[id] }))} />
    </>
  );
}

/** What a part covers and how its sums are done. It scrolls with the part, so it never takes room from the figures. */
const About = ({ note, how }: { note?: string; how: string }) => (
  <div className="mb-4">
    {note && <p className="mb-1 font-medium">{note}</p>}
    <details className="max-w-prose"><summary className="inline-block text-sm font-medium underline underline-offset-4">How this is worked out</summary><p className="mt-2">{how}</p></details>
  </div>
);

type Week = ReturnType<typeof weeklyNumbers>[number];
const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"} done`;
/** Four charts over the same dates. Pointing at a week marks it in every weekly one. */
function Weeks({ ws, units, weeks, from, to, today, hoursNote, judged }: { ws: Workspace; units: UnitMap; weeks: Week[]; from: ISODate; to: ISODate; today: ISODate; hoursNote: string; judged: boolean }) {
  const [at, setAt] = useState<number | null>(null), [dayAt, setDayAt] = useState<number | null>(null);
  // The week's first day, not its place in the row, so a change of filter never shows another week's records.
  const [open, setOpen] = useState<{ chart: "things" | "consistency" | "hours" | "weekday"; key: string } | null>(null);
  const days = weekdayTotals(ws, from, to);
  const full = (w: Week) => (w.from === w.to ? fmt(w.from) : `${fmt(w.from, w.from.slice(0, 7) === w.to.slice(0, 7) ? "d" : "d MMM")} to ${fmt(w.to)}`);
  const weekly = (chart: "things" | "consistency" | "hours", label: string, text: (w: Week) => string, more: Partial<Parameters<typeof Plot>[0]> = {}) => {
    const k = open?.chart === chart ? weeks.findIndex((w) => w.from === open.key) : -1;
    const go = (i: number) => setOpen({ chart, key: weeks[i].from });
    const w = weeks[k];
    return <>
      <Chart title={label}><Plot label={label} marks={weeks.map((x) => ({ label: x.label, full: full(x), value: x[chart], text: text(x), opens: chart === "consistency" ? x.consistency !== null : undefined }))} at={at} onAt={setAt} open={k < 0 ? null : k} onOpen={(i) => (i === k ? setOpen(null) : go(i))} {...more} /></Chart>
      {w && <Ledger key={chart} title={`${full(w)}: ${text(w)}`} behind={behind(ws, units, chart, w.from, w.to, today)} onClose={() => setOpen(null)} onPrev={k > 0 ? () => go(k - 1) : undefined} onNext={k < weeks.length - 1 ? () => go(k + 1) : undefined} />}
    </>;
  };
  const d = open?.chart === "weekday" ? days.findIndex((x) => x.label === open.key) : -1;
  const DAY = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  return (
    <div className="grid gap-x-6 gap-y-5 [grid-auto-flow:dense] @3xl:grid-cols-2">
      {weekly("things", "Things done each week", (w) => things(w.things))}
      {judged ? weekly("consistency", "Habit consistency each week", (w) => (w.consistency === null ? "No session was due" : `${w.consistency}% consistent`), { kind: "line", unit: "%", max: 100 }) : <Chart title="Habit consistency each week"><p>No habit sessions were due in this range.</p></Chart>}
      <Chart title="When you get things done"><Plot label="When you get things done" marks={days.map((x) => ({ label: x.label, full: DAY[x.day], value: x.value, text: things(x.value) }))} at={dayAt} onAt={setDayAt} open={d < 0 ? null : d} onOpen={(i) => setOpen(i === d ? null : { chart: "weekday", key: days[i].label })} /></Chart>
      {d >= 0 && <Ledger key="weekday" newestFirst title={`${DAY[days[d].day]}: ${things(days[d].value)}`} behind={{ records: recordsIn(ws, from, to).filter((r) => weekday(r.date) === days[d].day) }} onClose={() => setOpen(null)}
        onPrev={d > 0 ? () => setOpen({ chart: "weekday", key: days[d - 1].label }) : undefined} onNext={d < 6 ? () => setOpen({ chart: "weekday", key: days[d + 1].label }) : undefined} />}
      {hoursNote ? <Chart title="Hours logged each week"><p>{hoursNote}</p></Chart> : weekly("hours", "Hours logged each week", (w) => `${w.hours} ${w.hours === 1 ? "hour" : "hours"} logged`, { unit: "h" })}
    </div>
  );
}

/** One goal's line. Opening a point shows what moved it since the point before. */
function GoalLine({ ws, g, units, from, to, today }: { ws: Workspace; g: Goal; units: UnitMap; from: ISODate; to: ISODate; today: ISODate }) {
  const [at, setAt] = useState<number | null>(null), [open, setOpen] = useState<ISODate | null>(null);
  const points = useMemo(() => goalPoints(ws, g, units, from, to, today), [ws, g, units, from, to, today]);
  const moves = useMemo(() => points.map((x) => goalRecords(ws, g, x.since, x.date).length > 0), [ws, g, points]);
  if (points.length < 2) return <Chart title={g.title}><p>One day of records so far: {points[0]?.value ?? 0}%.</p></Chart>;
  const word = g.progress_type === "habits" ? "consistent" : "complete", k = points.findIndex((p) => p.date === open), p = points[k];
  const text = (v: number | null) => (v === null ? "Nothing to judge yet" : `${v}% ${word}`);
  return <>
    <Chart title={g.title}><Plot label={`${g.title}, ${g.progress_type === "habits" ? "consistency" : "progress"} over time`} kind="line" step={g.progress_type !== "habits"} unit="%" max={100} height={150}
      marks={points.map((x, j) => ({ label: x.label, full: fmt(x.date), value: x.value, text: text(x.value), opens: moves[j] }))} at={at} onAt={setAt} open={k < 0 ? null : k} onOpen={(i) => setOpen(i === k ? null : points[i].date)} /></Chart>
    {p && <Ledger title={`${g.title}, ${k ? `${fmt(p.since, "d MMM")} to ${fmt(p.date)}` : `up to ${fmt(p.date)}`}: ${k && points[k - 1].value !== p.value && points[k - 1].value !== null ? `${points[k - 1].value}% to ${p.value}%` : text(p.value)}`} behind={{ records: goalRecords(ws, g, p.since, p.date) }} onClose={() => setOpen(null)}
      onPrev={k > 0 ? () => setOpen(points[k - 1].date) : undefined} onNext={k < points.length - 1 ? () => setOpen(points[k + 1].date) : undefined} />}
  </>;
}

const Chart = ({ title, children }: { title: string; children: ReactNode }) => <div className="min-w-0"><h3 className="mb-1.5 font-bold">{title}</h3><div className="panel p-3">{children}</div></div>;

const MAX_LINES = 6;
function GoalProgress({ ws, scoped, units, from, to, today, clear }: { ws: Workspace; scoped: Workspace; units: UnitMap; from: ISODate; to: ISODate; today: ISODate; clear: ReactNode }) {
  const [picked, setPicked] = useState<string[] | null>(null);
  const goals = scoped.goals.filter((g) => g.status !== "archived");
  if (!goals.length) return <Empty title="No goals to show" action={ws.goals.length ? clear : <ButtonLink href="/goals">See goals</ButtonLink>}>{ws.goals.length ? "No goal matches these filters." : "Add a goal and its progress appears here."}</Empty>;
  const groups = [...ws.categories.map((c) => ({ id: c.id, name: c.name, color: c.color })), { id: "none", name: "No category", color: "transparent" }]
    .map((c) => ({ ...c, goals: goals.filter((g) => (categoryOf(ws, g)?.id ?? "none") === c.id).map((g) => ({ g, p: goalProgress(ws, g, today) })).sort((a, b) => Number(isOpenGoal(b.g)) - Number(isOpenGoal(a.g)) || (b.p.percent ?? -1) - (a.p.percent ?? -1)) }))
    .filter((c) => c.goals.length);
  const started = goals.filter((g) => { const first = firstRecord(ws, g, units); return first !== null && first <= to; });
  const shown = (picked ? started.filter((g) => picked.includes(g.id)) : started.filter(isOpenGoal)).slice(0, picked ? MAX_LINES : 4);
  const on = new Set(shown.map((g) => g.id));
  const flip = (g: Goal) => setPicked(on.has(g.id) ? [...on].filter((x) => x !== g.id) : [...on, g.id]);
  return (
    <>
      <div className="grid gap-6">{groups.map((c) => (
        <section key={c.id} aria-label={c.name}>
          <h3 className="flex items-center gap-3 border-3 border-b-0 border-ink bg-panel px-4 py-2.5 text-lg font-bold"><span aria-hidden className={cx("size-4 border-2 border-ink", c.id === "none" && "hatch")} style={{ backgroundColor: hue(c.color) }} />{c.name}<span className="data ml-auto font-normal whitespace-nowrap">{c.goals.filter(({ g }) => g.status === "completed").length} of {c.goals.length} complete</span></h3>
          <ul className="panel divide-y-2 divide-ink">{c.goals.map(({ g, p }) => (
            <li key={g.id} className="grid items-center gap-x-6 gap-y-2 p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_9rem]">
              <div className="min-w-0"><Link href={`/goals/${g.id}`} className="inline-block py-0.5 font-semibold hover:underline">{g.title}</Link><p className="data text-muted">{g.status === "completed" ? "Completed. " : ""}{PROGRESS_LABEL[g.progress_type]}: {p.detail}</p></div>
              <ProgressBar percent={p.percent} label={g.title} /><p className="md:text-right">{p.percent === null ? "No data" : <><strong>{p.percent}%</strong> {p.word}</>}</p>
            </li>
          ))}</ul>
        </section>
      ))}</div>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">{Object.entries(STATUS_LABEL).map(([s, l]) => <div key={s} className="flex items-baseline gap-2"><dd className="display text-2xl">{scoped.goals.filter((g) => g.status === s).length}</dd><dt>{l}</dt></div>)}</dl>

      <h3 className="mt-10 mb-2 text-lg font-bold">Progress over time</h3>
      {!started.length ? <p>No goal had progress recorded by {fmt(to)}. A line appears after the first record.</p> : <>
        <div role="group" aria-label="Goals to chart" className="mb-4 flex flex-wrap gap-2">{started.map((g) => (
          <button key={g.id} type="button" aria-pressed={on.has(g.id)} disabled={!on.has(g.id) && on.size >= MAX_LINES} onClick={() => flip(g)}
            className={cx("min-h-10 max-w-full border-2 border-ink px-3 py-1 text-left font-medium disabled:opacity-50", on.has(g.id) ? "bg-ink text-paper" : "bg-panel enabled:hover:bg-shade")}><span aria-hidden>{on.has(g.id) ? "✓ " : "+ "}</span>{g.title}</button>
        ))}</div>
        {on.size >= MAX_LINES && <p className="mb-4">Six is the most at once. Take one off to add another.</p>}
        {shown.length ? <div className="grid gap-6 [grid-auto-flow:dense] @2xl:grid-cols-2 @6xl:grid-cols-3">{shown.map((g) => <GoalLine key={g.id} {...{ ws, g, units, from, to, today }} />)}</div> : <p>Choose a goal above to draw its line.</p>}
      </>}
    </>
  );
}

/** A short written review per month, so the numbers come with a reason. */
function Review({ month }: { month: ISODate }) {
  const { ws, commit } = useWorkspace();
  const key = month.slice(0, 7);
  const r = ws.reflections.find((x) => x.month === key);
  const text = z.string().trim().max(5000, "Keep this under 5,000 characters");
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">Your review of {fmt(month, "MMMM yyyy")} (optional)</h3>
      <div className="blueprint border-2 border-ink p-5 sm:p-7">
        <Form key={key} schema={z.object({ built: text, learned: text, next: text })} onValid={(v) => {
          if (!r && !v.built && !v.learned && !v.next) return "Write something in at least one box first.";
          commit([r ? { t: "patch", table: "reflections", id: r.id, patch: v } : { t: "insert", table: "reflections", row: { id: uid(), month: key, ...v } }], { message: `${fmt(month, "MMMM")} review saved` });
        }}>
          <div className="grid gap-5 lg:grid-cols-3">
            <AreaField label="What did you build?" name="built" rows={5} defaultValue={r?.built} />
            <AreaField label="What did you learn?" name="learned" rows={5} defaultValue={r?.learned} />
            <AreaField label="What comes next?" name="next" rows={5} defaultValue={r?.next} />
          </div>
          <Button type="submit" className="justify-self-start">Save review</Button>
        </Form>
      </div>
    </div>
  );
}
