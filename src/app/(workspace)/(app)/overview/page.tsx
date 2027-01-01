"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { TrendChart } from "@/components/charts";
import { GoalCard } from "@/components/goal-card";
import { HabitRow } from "@/components/habit-row";
import { WorkRow } from "@/components/task-row";
import { Panes, type Pane } from "@/components/panes";
import { Button, ButtonLink, Empty, PageHeader } from "@/components/ui";
import { YearWall } from "@/components/year-wall";
import { useComposer } from "@/components/forms/composer";
import { useWorkspace } from "@/components/app/workspace-provider";
import { activityByDay } from "@/lib/achievements";
import { weeklyActivity, weeklyConsistency } from "@/lib/analytics";
import { addDays, daysBetween, fmt, relativeDay, timeIn } from "@/lib/dates";
import { habitData, habitStats, isScheduled } from "@/lib/habits";
import { isOpenGoal } from "@/lib/progress";
import { PLAN_YEAR } from "@/lib/types";

export default function Overview() {
  const { ws, today } = useWorkspace();
  const c = useComposer();
  const days = useMemo(() => activityByDay(ws), [ws]);
  const hour = Number(timeIn(ws.profile.timezone).slice(0, 2));
  const hello = hour < 5 || hour >= 18 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon";
  const open = ws.goals.filter(isOpenGoal);
  const active = ws.goals.filter((g) => g.status === "in_progress");
  const soon = ws.milestones.filter((m) => !m.completed_on && m.target_date && m.target_date <= addDays(today, 30)).sort((a, b) => a.target_date!.localeCompare(b.target_date!));
  const habits = ws.habits.filter((h) => h.status === "active");
  const streaks = habits.map((h) => ({ h, s: habitStats(habitData(ws, h), today) })).sort((a, b) => b.s.current - a.s.current);
  const dueHabits = habits.filter((h) => isScheduled(habitData(ws, h), today));
  const tasks = ws.tasks.filter((t) => (t.due_date && t.due_date <= today && !t.completed_on) || (t.completed_on === today && t.due_date)).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const recent = [...ws.activity].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
  const dayNo = daysBetween(`${PLAN_YEAR}-01-01`, today) + 1;
  const laid = [...days.keys()].filter((d) => d.startsWith(`${PLAN_YEAR}`)).length;
  const from = addDays(today, -55);
  const best = streaks[0];

  const panes: Pane[] = [
    {
      id: "today", label: "Today", title: "Today's focus", count: tasks.length + dueHabits.length, className: "lg:col-span-4 lg:row-start-2",
      action: <Button size="sm" variant="outline" onClick={() => c.create("task")}><Plus className="size-4" />Task</Button>,
      body: dueHabits.length + tasks.length ? (
        <ul className="panel divide-y-2 divide-ink">
          {tasks.map((t) => <WorkRow key={t.id} type="task" item={t} showGoal actions={false} />)}
          {dueHabits.map((h) => <HabitRow key={h.id} habit={h} date={today} />)}
        </ul>
      ) : <Empty title="Nothing planned today" action={<><Button onClick={() => c.create("task")}>Add task</Button><Button variant="outline" onClick={() => c.create("habit")}>Add habit</Button></>}>Tasks due today and habits scheduled for today show up here.</Empty>,
    },
    {
      id: "year", label: "Your year", className: "lg:col-span-12 lg:row-start-1 lg:[&_h2]:sr-only lg:[&>div:first-child]:m-0 lg:[&>div:first-child]:min-h-0", own: true,
      body: (
        <div className="grid gap-4 lg:grid-cols-12 lg:gap-x-5 lg:gap-y-3">
          <section aria-label="Your year in bricks" className="blueprint flex flex-col justify-center gap-3 border-3 border-ink p-4 lg:col-span-5 lg:px-4 lg:py-3">
            <YearWall days={days} today={today} className="w-full max-w-md self-center" />
            <p className="bg-paper text-sm font-medium">
              {dayNo < 1 ? `${1 - dayNo} ${dayNo === 0 ? "day" : "days"} until work starts. Each day you record something in 2027 lays one brick.`
                : dayNo > 365 ? `${laid} of 365 bricks laid in 2027.`
                  : `Day ${dayNo} of 365. ${laid} ${laid === 1 ? "brick" : "bricks"} laid. Each day you record something adds one.`}
            </p>
          </section>
          <dl className="on-ink grid grid-cols-2 content-stretch bg-coal text-paper sm:grid-cols-3 lg:col-span-7">
            <Stat n={active.length} label="Active goals" href="/goals" />
            <Stat n={ws.goals.filter((g) => g.status === "completed").length} label="Completed goals" href="/goals?status=completed" />
            <Stat n={soon.length} label="Milestones in the next 30 days" href="/goals?tab=timeline" />
            <Stat n={habits.length} label="Habits tracked" href="/tracker" />
            <Stat n={best?.s.current ?? 0} label={best?.s.current ? `${best.s.kind === "week" ? "Week" : "Session"} streak: ${best.h.name}` : "Current streak"} href="/tracker" />
            <Stat n={weeklyActivity(ws, today, today)[0].value} label="Things done this week" href="/analytics" />
          </dl>
          {ws.profile.priorities.length > 0 && (
            <ol aria-label="Your priorities" className="grid gap-x-8 gap-y-2 lg:col-span-12 lg:flex lg:flex-wrap">
              {ws.profile.priorities.map((p, i) => <li key={i} className="flex min-w-0 items-baseline gap-2.5"><span className="display text-2xl text-mark" aria-hidden>{i + 1}</span><span className="min-w-0 text-lg font-semibold break-words lg:text-base">{p}</span></li>)}
            </ol>
          )}
        </div>
      ),
    },
    {
      id: "goals", label: "Goals", className: "lg:col-span-4 lg:row-start-2", action: <Link href="/goals" className="font-semibold underline underline-offset-4">All goals</Link>,
      body: open.length ? <div className="grid gap-4 @2xl:grid-cols-2">{[...open].sort((a, b) => rank(a.priority) - rank(b.priority) || (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999")).map((g) => <GoalCard key={g.id} goal={g} />)}</div>
        : <Empty title="No goals yet" action={<Button onClick={() => c.create("goal")}>Add goal</Button>}>Name one thing you want to have done by the end of 2027.</Empty>,
    },
    {
      id: "soon", label: "Coming up", slot: "more", action: <Link href="/goals?tab=timeline" className="font-semibold underline underline-offset-4">Timeline</Link>,
      body: soon.length ? <ul className="panel divide-y-2 divide-ink">{soon.map((m) => <WorkRow key={m.id} type="milestone" item={m} showGoal actions={false} />)}</ul>
        : <p>No milestones due in the next 30 days.</p>,
    },
    {
      id: "recent", label: "Recent", slot: "more",
      body: recent.length ? (
        <ul className="border-t-2 border-ink">{recent.map((a) => (
          <li key={a.id} className="flex justify-between gap-4 border-b border-line py-2"><span className="min-w-0">{a.title}</span><span className="data shrink-0 text-muted">{relativeDay(a.event_date, today)}</span></li>
        ))}</ul>
      ) : <p>Completed work and logged progress will be listed here.</p>,
    },
    ...(days.size > 0 ? [{
      id: "charts", label: "Charts", slot: "more",
      body: <div className="grid gap-5">
        <ChartPanel title="Things done each week"><TrendChart data={weeklyActivity(ws, from, today)} name="Things done" /></ChartPanel>
        {habits.length > 0 && <ChartPanel title="Habit consistency each week"><TrendChart kind="line" unit="%" max={100} data={weeklyConsistency(ws, from, today)} name="Consistency" /></ChartPanel>}
      </div>,
    }] : []),
  ];

  return (
    <>
      <PageHeader art="overview" title="2027 / Your year in progress" intro={`${hello}, ${ws.profile.display_name || "there"}. It's ${fmt(today, "EEEE d MMMM")}.`}>
        <Button onClick={() => c.create("goal")}><Plus className="size-5" />Goal</Button>
        <Button variant="outline" onClick={() => c.logProgress()}>Log progress</Button>
        <Button variant="outline" onClick={() => c.create("habit")}><Plus className="size-5" />Habit</Button>
        {/* On smaller screens the map has its own place in the bar at the bottom. */}
        <ButtonLink variant="outline" href="/map" className="max-lg:hidden">Open Year Map</ButtonLink>
      </PageHeader>
      <Panes label="Overview" panes={panes} slots={{ more: { label: "More about your year", className: "lg:col-span-4 lg:row-start-2" } }}
        className="lg:grid lg:grid-cols-12 lg:gap-5 one:grid-rows-[auto_minmax(0,1fr)]" />
    </>
  );
}
const rank = (p: string) => ["high", "medium", "low"].indexOf(p);
function Stat({ n, label, href }: { n: number; label: string; href: string }) {
  return (
    <div className="group relative flex flex-row-reverse items-center justify-end gap-3 border border-(--edge) px-3 py-2.5 hover:bg-accent hover:text-coal max-sm:flex-col-reverse max-sm:items-start max-sm:gap-1">
      <dt className="min-w-0 text-sm leading-tight"><Link href={href} className="line-clamp-3 break-words after:absolute after:inset-0">{label}</Link></dt>
      <dd className="display text-4xl text-accent group-hover:text-coal">{n}</dd>
    </div>
  );
}
const ChartPanel = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="mb-2 font-bold">{title}</h3><div className="panel p-3">{children}</div></section>;
