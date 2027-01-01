"use client";

import { ChevronLeft, ChevronRight, Pause, Pencil, Play, Plus, Archive, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { logHabit, setHabitStatus } from "@/lib/actions";
import { addDays, fmt, range, relativeDay, weekStart } from "@/lib/dates";
import { countUnits, describeSchedule, habitData, habitStats, isScheduled, runLabel, scheduleOn, type HabitData } from "@/lib/habits";
import { goalOf } from "@/lib/hierarchy";
import type { Habit, ISODate } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { useComposer } from "./forms/composer";
import { HabitRow } from "./habit-row";
import { MonthGrid, MonthNav } from "./month-grid";
import { WorkRow } from "./task-row";
import { Fit, Panes, type Pane } from "./panes";
import { Button, cx, Empty, IconButton, PageHeader, Switcher, Tag } from "./ui";

export function Tracker() {
  const { ws, today } = useWorkspace();
  const c = useComposer();
  const [picked, setPicked] = useState<ISODate | null>(null); // null follows today, even past midnight
  const day = picked ?? today;
  const [show, setShow] = useState<Habit["status"]>("active");
  const [habitId, setHabitId] = useState<string | null>(null);
  const all = useMemo(() => ws.habits.map((h) => habitData(ws, h)), [ws]);
  const onDay = all.filter((d) => d.habit.status !== "archived" && isScheduled(d, day));
  const tasks = ws.tasks.filter((t) => t.due_date === day);
  const list = all.filter((d) => d.habit.status === show);
  const current = list.find((d) => d.habit.id === habitId) ?? list[0];
  const from = weekStart(day, ws.profile.week_starts_on);
  const week = range(from, addDays(from, 6));
  const doneCount = onDay.filter((d) => d.logs.get(day)?.completed).length;
  const pick = (d: ISODate) => setPicked(d === today ? null : d);

  const panes: Pane[] = [
    {
      id: "day", label: "Today", title: day === today ? "Today" : fmt(day, "EEEE d MMMM"),
      action: (
        <div className="flex items-center gap-1">
          {day !== today && <Button size="sm" variant="outline" onClick={() => setPicked(null)}>Back to today</Button>}
          <IconButton label="Previous week" onClick={() => pick(addDays(day, -7))}><ChevronLeft /></IconButton>
          <IconButton label="Next week" disabled={addDays(from, 7) > today} onClick={() => pick(addDays(day, 7) > today ? today : addDays(day, 7))}><ChevronRight /></IconButton>
        </div>
      ),
      top: (
        <div className="relative grid grid-cols-7 border-3 border-ink bg-panel" role="group" aria-label="Choose a day">
          <span aria-hidden className="marker absolute inset-y-0 left-0 w-1/7 bg-accent" style={{ transform: `translateX(${week.indexOf(day) * 100}%)` }} />
          {week.map((d) => {
            const due = all.filter((x) => x.habit.status !== "archived" && isScheduled(x, d));
            const done = due.filter((x) => x.logs.get(d)?.completed).length;
            return (
              <button key={d} disabled={d > today} aria-pressed={d === day} aria-label={`${fmt(d, "EEEE d MMMM")}, ${done} of ${due.length} done`} onClick={() => pick(d)}
                className={cx("relative grid justify-items-center border-ink py-2.5 -outline-offset-4 not-last:border-r-2 disabled:text-muted", d === day ? "text-coal" : "enabled:hover:bg-shade")}>
                <span className="data">{fmt(d, "EEE")}</span><span className={cx("display text-2xl sm:text-3xl", d === today && "underline decoration-mark decoration-4 underline-offset-4")}>{Number(d.slice(8))}</span>
                <span className="data mt-1">{d <= today && due.length ? `${done}/${due.length}` : "\u00a0"}</span>
              </button>
            );
          })}
        </div>
      ),
      body: (
        <>
          {onDay.length + tasks.length ? (
            <ul className="panel divide-y-2 divide-ink border-t-0!">
              {onDay.map((d) => <HabitRow key={d.habit.id} habit={d.habit} date={day} notes />)}
              {tasks.map((t) => <WorkRow key={t.id} type="task" item={t} showGoal actions={false} />)}
            </ul>
          ) : <p className="panel border-t-0! p-5">Nothing scheduled {day === today ? "today" : "that day"}. Rest days don&apos;t break a streak.</p>}
          {onDay.length > 0 && doneCount === onDay.length && <p className="cut mt-3 inline-block bg-accent px-3 py-1.5 font-semibold">Every habit planned for {day === today ? "today" : "this day"} is done.</p>}
        </>
      ),
    },
    ...(ws.habits.length ? [{
      id: "records", label: "Habit records", own: true,
      action: <Switcher label="Habit status" value={show} onChange={setShow} options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }, { value: "archived", label: "Archived" }]} />,
      body: current ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,9fr)] one:min-h-0 one:flex-1 one:grid-rows-[minmax(0,1fr)]">
          <Fit label="Habits">
            <ul className="panel divide-y-2 divide-ink">
              {list.map((d) => {
                const s = habitStats(d, today);
                return <li key={d.habit.id}><button aria-pressed={d === current} onClick={() => setHabitId(d.habit.id)} className={cx("flex w-full items-center gap-3 p-3 text-left -outline-offset-4", d === current ? "bg-ink text-paper" : "hover:bg-shade")}>
                  <span className="min-w-0 flex-1"><strong className="block leading-snug break-words">{d.habit.name}</strong><span className="data">{describeSchedule(d.schedules.at(-1) ?? null)}</span></span>
                  <span className="display text-3xl" aria-label={`Current streak ${s.current}`}>{s.current}</span></button></li>;
              })}
            </ul>
          </Fit>
          <Fit label={`Record of ${current.habit.name}`}><HabitRecord key={current.habit.id} d={current} /></Fit>
        </div>
      ) : <p>No {show} habits.</p>,
    }] : []),
  ];

  return (
    <>
      <PageHeader art="tracker" title="Daily Tracker" intro="Tick off the day and watch your streaks."><Button onClick={() => c.create("habit")}><Plus className="size-5" />Habit</Button></PageHeader>
      {!ws.habits.length && !tasks.length ? (
        <Empty title="No habits yet" action={<Button onClick={() => c.create("habit")}>Add habit</Button>}>Pick something small that supports a goal. Choose the days it should happen, and only those days will count.</Empty>
      ) : <Panes label="Daily Tracker" panes={panes} className={ws.habits.length ? "grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 lg:grid one:grid-rows-[minmax(0,1fr)]" : "one:flex one:flex-col"} />}
    </>
  );
}

function HabitRecord({ d }: { d: HabitData }) {
  const { ws, today, commit } = useWorkspace();
  const c = useComposer();
  const h = d.habit;
  const s = habitStats(d, today);
  const [month, setMonth] = useState<ISODate>(`${today.slice(0, 7)}-01`);
  const goal = goalOf(ws, h);
  const change = (status: Habit["status"], message: string) => commit(setHabitStatus(ws, h, status, today), { message });
  const weeks = s.kind === "week";
  return (
    <div className="panel min-w-0 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-xl font-bold">{h.name}</h3><p className="text-muted">{describeSchedule(scheduleOn(d, today) ?? d.schedules[0] ?? null)}, since {fmt(h.start_date)}{goal && <>. Supports {goal.title}</>}</p></div>
        <div className="flex flex-wrap gap-1">
          <IconButton label="Edit habit" onClick={() => c.edit({ type: "habit", id: h.id })}><Pencil className="size-5" /></IconButton>
          {h.status === "active" ? <IconButton label="Pause habit" onClick={() => change("paused", "Habit paused. Your streak is safe.")}><Pause className="size-5" /></IconButton>
            : <IconButton label="Resume habit" onClick={() => change("active", "Habit resumed")}><Play className="size-5" /></IconButton>}
          {h.status !== "archived" && <IconButton label="Archive habit" onClick={() => change("archived", "Habit archived")}><Archive className="size-5" /></IconButton>}
          <IconButton label="Delete habit" onClick={() => c.remove({ type: "habit", id: h.id })}><Trash2 className="size-5" /></IconButton>
        </div>
      </div>
      {h.description && <p className="mt-2 max-w-prose">{h.description}</p>}
      <dl className="mt-4 grid grid-cols-2 border-t-2 border-l-2 border-ink @md:grid-cols-3">
        {[[s.current, `Current streak (${weeks ? "weeks" : "sessions"})`], [s.longest, `Longest streak (${weeks ? "weeks" : "sessions"})`], [s.total, "Total completed"],
          [pct(s.week), "Last 7 days"], [pct(s.month), "Last 30 days"], [pct(s.overall), "Since the start"]].map(([v, l]) => (
          <div key={l} className="flex flex-col-reverse border-r-2 border-b-2 border-ink px-3 py-2"><dt className="text-sm">{l}</dt><dd className="display text-2xl">{v}</dd></div>
        ))}
      </dl>
      <div className="mt-4 grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div>
          <div className="mb-2 flex justify-end"><MonthNav month={month} onChange={setMonth} today={today} /></div>
          <MonthGrid month={month} weekStartsOn={ws.profile.week_starts_on}>{(day, inMonth) => {
            const log = d.logs.get(day);
            const due = isScheduled(d, day);
            const done = log?.completed;
            const missed = due && !done && day < today && !weeks;
            const state = done ? "done" : !due ? "not scheduled" : missed ? "missed" : "open";
            return (
              <button key={day} disabled={day > today || day < h.start_date} aria-pressed={Boolean(done)} aria-label={`${fmt(day)}: ${state}`} title={`${relativeDay(day, today)}: ${state}${log?.value ? `, ${log.value}` : ""}${log?.note ? `. ${log.note}` : ""}`}
                onClick={() => commit(logHabit(ws, h, day, done ? { completed: false, value: null } : { completed: true }, today))}
                className={cx("data relative min-h-10 @lg:aspect-[5/3] border-r-2 border-b-2 border-ink p-1 text-left align-top -outline-offset-4", !inMonth && "opacity-45",
                  done ? "bg-accent" : due ? "bg-field enabled:hover:bg-shade" : "hatch", day === today && "font-bold underline")}>
                {Number(day.slice(8))}{missed && <span aria-hidden className="absolute right-1.5 bottom-0.5 text-base leading-none font-bold text-danger-ink">×</span>}
              </button>
            );
          }}</MonthGrid>
          <p className="mt-2 text-sm text-muted">Select a day to tick it on or off. Hatched days aren&apos;t scheduled and never count against you.</p>
        </div>
        <div>
          <h4 className="mb-2 font-bold">Streak history</h4>
          {s.runs.length ? <ul className="max-h-72 overflow-y-auto border-t-2 one:max-h-none border-ink">{[...s.runs].slice(0, 20).map((r) => (
            <li key={r.start} className="border-b border-line py-2"><strong>{countUnits(r.length, r.kind)}</strong>{r.length === s.longest && r.kind === s.kind && <span className="ml-2"><Tag tone="yellow">Longest</Tag></span>}<span className="block text-sm text-muted">{runLabel(r)}</span></li>
          ))}</ul> : <p>Your first streak starts with the next session.</p>}
        </div>
      </div>
    </div>
  );
}
const pct = (n: number | null) => (n === null ? "New" : `${n}%`);
