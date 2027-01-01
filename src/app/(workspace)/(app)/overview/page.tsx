"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { TrendChart } from "@/components/charts";
import { GoalCard } from "@/components/goal-card";
import { HabitRow } from "@/components/habit-row";
import { WorkRow } from "@/components/task-row";
import { Button, ButtonLink, Empty, Section } from "@/components/ui";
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
  const recent = [...ws.activity].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);
  const featured = [...open].sort((a, b) => rank(a.priority) - rank(b.priority) || (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999")).slice(0, 4);
  const dayNo = daysBetween(`${PLAN_YEAR}-01-01`, today) + 1;
  const laid = [...days.keys()].filter((d) => d.startsWith(`${PLAN_YEAR}`)).length;
  const from = addDays(today, -55);
  const best = streaks[0];

  return (
    <>
      <header className="mb-8 border-b-4 border-ink pb-5">
        <h1 className="display text-5xl sm:text-6xl xl:text-7xl">2027 / Your year in progress</h1>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-lg">{hello}, {ws.profile.display_name || "there"}. It&apos;s {fmt(today, "EEEE d MMMM yyyy")}.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => c.create("goal")}><Plus className="size-5" />Goal</Button>
            <Button variant="outline" onClick={() => c.logProgress()}>Log progress</Button>
            <Button variant="outline" onClick={() => c.create("habit")}><Plus className="size-5" />Habit</Button>
            <ButtonLink variant="outline" href="/map">Open Year Map</ButtonLink>
          </div>
        </div>
      </header>

      <div className="grid gap-x-10 gap-y-12 xl:grid-cols-12">
        <section aria-label="Your year in bricks" className="blueprint relative flex flex-col justify-center border-2 border-ink p-5 sm:p-7 xl:col-span-7">
          <YearWall days={days} today={today} className="w-full" />
          <p className="mt-5 max-w-prose bg-paper font-medium">
            {dayNo < 1 ? `${1 - dayNo} ${dayNo === 0 ? "day" : "days"} until work starts. Each day you record something in 2027 lays one brick.`
              : dayNo > 365 ? `${laid} of 365 bricks laid in 2027.`
                : `Day ${dayNo} of 365. ${laid} ${laid === 1 ? "brick" : "bricks"} laid. Each day you record something adds one.`}
          </p>
        </section>
        <dl className="on-ink grid grid-cols-2 content-stretch bg-coal sm:grid-cols-3 text-paper xl:col-span-5">
          <Stat n={active.length} label="Active goals" href="/goals" />
          <Stat n={ws.goals.filter((g) => g.status === "completed").length} label="Completed goals" href="/goals?status=completed" />
          <Stat n={soon.length} label="Milestones in the next 30 days" href="/goals?tab=timeline" />
          <Stat n={habits.length} label="Habits tracked" href="/tracker" />
          <Stat n={best?.s.current ?? 0} label={best?.s.current ? `${best.s.kind === "week" ? "Week" : "Session"} streak: ${best.h.name}` : "Current streak"} href="/tracker" />
          <Stat n={weeklyActivity(ws, today, today)[0].value} label="Things done this week" href="/analytics" />
        </dl>

        {ws.profile.priorities.length > 0 && (
          <ol aria-label="Your priorities" className="flex flex-wrap items-baseline gap-x-10 gap-y-2 xl:col-span-12">
            {ws.profile.priorities.map((p, i) => <li key={i} className="flex items-baseline gap-3"><span className="display text-4xl text-mark" aria-hidden>{i + 1}</span><span className="text-xl font-semibold">{p}</span></li>)}
          </ol>
        )}

        <Section title="Today's focus" className="xl:col-span-7" action={<Button size="sm" variant="outline" onClick={() => c.create("task")}><Plus className="size-4" />Task</Button>}>
          {dueHabits.length + tasks.length ? (
            <ul className="panel divide-y-2 divide-ink">
              {tasks.map((t) => <WorkRow key={t.id} type="task" item={t} showGoal actions={false} />)}
              {dueHabits.map((h) => <HabitRow key={h.id} habit={h} date={today} />)}
            </ul>
          ) : <Empty title="Nothing planned today" action={<><Button onClick={() => c.create("task")}>Add task</Button><Button variant="outline" onClick={() => c.create("habit")}>Add habit</Button></>}>Tasks due today and habits scheduled for today show up here.</Empty>}
        </Section>
        <div className="grid content-start gap-10 xl:col-span-5">
          <Section title="Coming up" action={<Link href="/goals?tab=timeline" className="font-semibold underline underline-offset-4">Timeline</Link>}>
            {soon.length ? <ul className="panel divide-y-2 divide-ink">{soon.slice(0, 4).map((m) => <WorkRow key={m.id} type="milestone" item={m} showGoal actions={false} />)}</ul>
              : <p>No milestones due in the next 30 days.</p>}
          </Section>
          <Section title="Recent activity">
            {recent.length ? (
              <ul className="border-t-2 border-ink">{recent.map((a) => (
                <li key={a.id} className="flex justify-between gap-4 border-b border-line py-2"><span className="min-w-0">{a.title}</span><span className="data shrink-0 text-muted">{relativeDay(a.event_date, today)}</span></li>
              ))}</ul>
            ) : <p>Completed work and logged progress will be listed here.</p>}
          </Section>
        </div>

        <Section title="Goals" className="xl:col-span-12" action={<Link href="/goals" className="font-semibold underline underline-offset-4">All goals</Link>}>
          {featured.length ? <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-4">{featured.map((g) => <GoalCard key={g.id} goal={g} />)}</div>
            : <Empty title="No goals yet" action={<Button onClick={() => c.create("goal")}>Add goal</Button>}>Name one thing you want to have done by the end of 2027.</Empty>}
        </Section>

        {days.size > 0 && <>
          <ChartPanel title="Things done each week"><TrendChart data={weeklyActivity(ws, from, today)} name="Things done" /></ChartPanel>
          {habits.length > 0 && <ChartPanel title="Habit consistency each week"><TrendChart kind="line" unit="%" max={100} data={weeklyConsistency(ws, from, today)} name="Consistency" /></ChartPanel>}
        </>}
      </div>
    </>
  );
}
const rank = (p: string) => ["high", "medium", "low"].indexOf(p);
function Stat({ n, label, href }: { n: number; label: string; href: string }) {
  return (
    <div className="relative flex flex-col-reverse justify-end gap-1 border border-(--edge) p-4 transition-colors hover:bg-(--lift) sm:p-5">
      <dt><Link href={href} className="after:absolute after:inset-0">{label}</Link></dt>
      <dd className="display text-5xl text-accent">{n}</dd>
    </div>
  );
}
function ChartPanel({ title, children }: { title: string; children: ReactNode }) {
  return <Section title={title} className="xl:col-span-6"><div className="panel p-4">{children}</div></Section>;
}
