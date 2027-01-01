"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { addDays, daysBetween, fmt } from "@/lib/dates";
import { categoryOf, goalOf } from "@/lib/hierarchy";
import type { GoalStatus, ISODate, Milestone } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { useComposer } from "./forms/composer";
import { STATUS_LABEL } from "./forms/entity-forms";
import { GoalCard } from "./goal-card";
import { MonthGrid, MonthNav, shiftMonth } from "./month-grid";
import { WorkRow } from "./task-row";
import { Fit, Panes } from "./panes";
import { Button, cx, Empty, PageHeader, Section, Switcher } from "./ui";

type Tab = "goals" | "timeline" | "tasks";
export function GoalsView() {
  const q = useSearchParams();
  const router = useRouter();
  const c = useComposer();
  const tab = (["goals", "timeline", "tasks"].includes(q.get("tab") ?? "") ? q.get("tab") : "goals") as Tab;
  return (
    <>
      <PageHeader art="goals" tone="accent" title="Goals" intro="What you want done, and the steps there.">
        <Button onClick={() => c.create("goal")}><Plus className="size-5" />Goal</Button>
        <Button variant="outline" onClick={() => c.create("milestone")}><Plus className="size-5" />Milestone</Button>
        <Button variant="outline" onClick={() => c.create("task")}><Plus className="size-5" />Task</Button>
      </PageHeader>
      <Panes always label="Show" at={tab} onAt={(t) => router.replace(t === "goals" ? "/goals" : `/goals?tab=${t}`, { scroll: false })} panes={[
        { id: "goals", label: "Goals", own: true, body: <GoalList initial={q.get("status")} /> },
        { id: "timeline", label: "Milestones", body: <Timeline /> },
        { id: "tasks", label: "Tasks", own: true, body: <Tasks /> },
      ]} />
    </>
  );
}

function GoalList({ initial }: { initial: string | null }) {
  const { ws } = useWorkspace();
  const c = useComposer();
  const [status, setStatus] = useState<GoalStatus | "current">(initial && initial in STATUS_LABEL ? (initial as GoalStatus) : "current");
  const [cat, setCat] = useState("");
  const [query, setQuery] = useState("");
  const list = ws.goals
    .filter((g) => (status === "current" ? g.status !== "archived" && g.status !== "completed" : g.status === status))
    .filter((g) => !cat || (cat === "none" ? !categoryOf(ws, g) : categoryOf(ws, g)?.id === cat))
    .filter((g) => g.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999"));
  if (!ws.goals.length) return <Empty title="No goals yet" action={<Button onClick={() => c.create("goal")}>Add goal</Button>}>Start with one thing you want to have done by the end of 2027. You can break it down afterwards.</Empty>;
  return (
    <Fit label="Goals" top={
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="max-sm:col-span-2"><span className="sr-only">Search goals</span><input type="search" className="input" placeholder="Search goals" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <label><span className="sr-only">Category</span><select className="input" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{ws.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="none">No category</option></select></label>
        <label><span className="sr-only">Status</span><select className="input" value={status} onChange={(e) => setStatus(e.target.value as GoalStatus)}><option value="current">Current goals</option>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>}>
      {list.length ? <div className="grid gap-5 @2xl:grid-cols-2 @6xl:grid-cols-3">{list.map((g) => <GoalCard key={g.id} goal={g} />)}</div>
        : <Empty title="No goals match" action={<Button variant="outline" onClick={() => { setQuery(""); setCat(""); setStatus("current"); }}>Clear filters</Button>}>Try a different search, category or status.</Empty>}
    </Fit>
  );
}

/** Milestones as survey markers on a month scale, one row per goal. */
function Timeline() {
  const { ws, today } = useWorkspace();
  const c = useComposer();
  const at = (m: Milestone) => m.target_date ?? m.completed_on;
  const dated = ws.milestones.filter(at).sort((a, b) => at(a)!.localeCompare(at(b)!));
  if (!ws.milestones.length) return <Empty title="No milestones yet" action={<Button onClick={() => c.create("milestone")}>Add milestone</Button>}>Milestones are the checkpoints that show a goal is moving. Give each one a date to see it on the timeline.</Empty>;
  const dates = [...dated.map((m) => at(m)!), today].sort();
  const start: ISODate = `${dates[0].slice(0, 7)}-01`;
  let end = shiftMonth(`${dates.at(-1)!.slice(0, 7)}-01`, 1);
  while (daysBetween(start, end) < 150) end = shiftMonth(end, 1);
  const months: ISODate[] = [];
  for (let m = start; m < end; m = shiftMonth(m, 1)) months.push(m);
  const pct = (d: ISODate) => (daysBetween(start, d) / daysBetween(start, end)) * 100;
  const rows = [...new Map(dated.map((m) => [m.goal_id, goalOf(ws, m)])).entries()];
  const open = ws.milestones.filter((m) => !m.completed_on);
  const groups = [
    { title: "Overdue", list: open.filter((m) => m.target_date && m.target_date < today) },
    { title: "Next 30 days", list: open.filter((m) => m.target_date && m.target_date >= today && m.target_date <= addDays(today, 30)) },
    { title: "Later", list: open.filter((m) => m.target_date && m.target_date > addDays(today, 30)).sort((a, b) => a.target_date!.localeCompare(b.target_date!)) },
    { title: "No date", list: open.filter((m) => !m.target_date) },
    { title: "Completed", list: ws.milestones.filter((m) => m.completed_on) },
  ].filter((g) => g.list.length);
  return (
    <>
      <div className="panel mb-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Milestone timeline. The same milestones are listed below.">
        <div className="relative" style={{ minWidth: Math.max(640, months.length * 84) }}>
          <div className="data flex border-b-2 border-ink">{months.map((m) => <span key={m} className="border-ink px-2 py-1 not-last:border-r" style={{ width: `${(daysBetween(m, shiftMonth(m, 1)) / daysBetween(start, end)) * 100}%` }}>{fmt(m, m.slice(5, 7) === "01" || m === start ? "MMM yy" : "MMM")}</span>)}</div>
          <div className="relative">
            <div className="absolute inset-y-0 z-10 w-0.5 bg-main" style={{ left: `${pct(today)}%` }}><span className="data absolute top-0 bg-main px-1 text-white">Today</span></div>
            {rows.map(([id, goal]) => (
              <div key={id ?? "none"} className="border-b border-line pt-7 pb-2 last:border-0">
                <p className="sticky left-0 inline-block px-3 text-sm font-semibold">{goal ? <Link className="hover:underline" href={`/goals/${goal.id}`}>{goal.title}</Link> : "No goal"}</p>
                <div className="relative mx-0 h-12"><div className="absolute top-1/2 h-0.5 w-full bg-ink" />
                  {dated.filter((m) => m.goal_id === id).map((m) => (
                    <button key={m.id} title={`${m.title}, ${fmt(at(m)!)}`} aria-label={`Edit ${m.title}, ${fmt(at(m)!)}${m.completed_on ? ", complete" : ""}`} onClick={() => c.edit({ type: "milestone", id: m.id })}
                      className="absolute top-1/2 z-20 grid size-9 -translate-1/2 place-items-center" style={{ left: `clamp(18px, ${pct(at(m)!)}%, calc(100% - 18px))` }}>
                      <span className={cx("size-5 border-[3px] border-ink transition-transform hover:scale-125", m.kind === "milestone" && "rotate-45", m.completed_on ? "bg-accent" : at(m)! < today ? "bg-danger" : "bg-field")} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="mb-6 flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-hidden>
        {[["bg-field rotate-45", "Milestone"], ["bg-field", "Project"], ["bg-accent rotate-45", "Completed"], ["bg-danger rotate-45", "Overdue"]].map(([k, l]) => <span key={l} className="flex items-center gap-2"><span className={cx("size-3.5 border-2 border-ink", k)} />{l}</span>)}
      </p>
      <div className="grid items-start gap-x-6 gap-y-8 @3xl:grid-cols-2">{groups.map((g) => <Section key={g.title} title={g.title}><ul className="panel divide-y-2 divide-ink">{g.list.map((m) => <WorkRow key={m.id} type="milestone" item={m} showGoal />)}</ul></Section>)}</div>
    </>
  );
}

function Tasks() {
  const { ws, today } = useWorkspace();
  const c = useComposer();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [month, setMonth] = useState<ISODate>(`${today.slice(0, 7)}-01`);
  if (!ws.tasks.length) return <Empty title="No tasks yet" action={<Button onClick={() => c.create("task")}>Add task</Button>}>Tasks are the small, concrete steps. Attach them to a goal or milestone, or let them stand alone.</Empty>;
  const open = ws.tasks.filter((t) => !t.completed_on).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const groups = [
    { title: "Overdue", list: open.filter((t) => t.due_date && t.due_date < today) },
    { title: "Today", list: open.filter((t) => t.due_date === today) },
    { title: "Upcoming", list: open.filter((t) => t.due_date && t.due_date > today) },
    { title: "No date", list: open.filter((t) => !t.due_date) },
    { title: "Completed", list: ws.tasks.filter((t) => t.completed_on).sort((a, b) => b.completed_on!.localeCompare(a.completed_on!)) },
  ].filter((g) => g.list.length);
  return (
    <Fit label="Tasks" top={
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Switcher label="Task view" value={view} onChange={setView} options={[{ value: "list", label: "List" }, { value: "calendar", label: "Calendar" }]} />
        {view === "calendar" && <MonthNav month={month} onChange={setMonth} today={today} />}
      </div>}>
      {view === "list" ? <div className="grid items-start gap-x-6 gap-y-8 @3xl:grid-cols-2">{groups.map((g) => <Section key={g.title} title={g.title}><ul className="panel divide-y-2 divide-ink">{g.list.map((t) => <WorkRow key={t.id} type="task" item={t} showGoal />)}</ul></Section>)}</div> : (
        <MonthGrid month={month} weekStartsOn={ws.profile.week_starts_on}>{(d, inMonth) => {
          const due = ws.tasks.filter((t) => t.due_date === d);
          return (
            <div key={d} className={cx("min-h-20 min-w-0 border-r-2 border-b-2 border-ink p-1 sm:min-h-28", inMonth ? "bg-panel" : "hatch")}>
              <span className={cx("data px-1", d === today && "bg-main text-white")}>{Number(d.slice(8))}</span>
              {due.map((t) => <button key={t.id} onClick={() => c.edit({ type: "task", id: t.id })} title={t.title} className={cx("mt-1 block w-full truncate border-[1.5px] border-ink px-1 text-left text-xs font-medium sm:text-sm", t.completed_on ? "bg-accent line-through" : d < today ? "bg-danger text-white" : "bg-field hover:bg-shade")}>{t.title}</button>)}
            </div>
          );
        }}</MonthGrid>
      )}
    </Fit>
  );
}
