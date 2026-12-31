"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { z } from "zod";
import { activityByDay } from "@/lib/achievements";
import { uid } from "@/lib/actions";
import { weekdayPattern, weeklyActivity, weeklyConsistency, weeklyHours } from "@/lib/analytics";
import { addDays, fmt } from "@/lib/dates";
import { describeSchedule, habitData, habitStats, scheduleOn } from "@/lib/habits";
import { goalProgress, isOpenGoal, PROGRESS_LABEL } from "@/lib/progress";
import { PLAN_YEAR, type ISODate } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { TrendChart } from "./charts";
import { STATUS_LABEL } from "./forms/entity-forms";
import { MonthNav } from "./month-grid";
import { AreaField, Button, ButtonLink, Empty, Form, PageHeader, ProgressBar, Section, Switcher } from "./ui";

type Range = "4" | "12" | "26" | "year";
export function Analytics() {
  const { ws, today } = useWorkspace();
  const [r, setR] = useState<Range>("12");
  const jan1 = `${PLAN_YEAR}-01-01`;
  const from = r === "year" ? jan1 : addDays(today, -7 * Number(r) + 1);
  const days = activityByDay(ws);
  const activity = weeklyActivity(ws, from, today);
  const total = activity.reduce((n, d) => n + d.value, 0);
  const activeDays = [...days.keys()].filter((d) => d >= from && d <= today).length;
  const busiest = [...activity].sort((a, b) => b.value - a.value)[0];
  const open = ws.goals.filter(isOpenGoal);
  const measured = open.map((g) => ({ g, p: goalProgress(ws, g, today) })).sort((a, b) => (b.p.percent ?? -1) - (a.p.percent ?? -1));
  const habits = ws.habits.filter((h) => h.status !== "archived");
  const hasTime = ws.progress_logs.some((l) => l.kind === "time");

  return (
    <>
      <PageHeader title="Analytics" />
      {!days.size ? <Empty title="Nothing to chart yet" action={<ButtonLink href="/tracker">Open Daily Tracker</ButtonLink>}>Finish a task, tick off a habit or log some progress. The charts here are drawn only from what you record.</Empty> : (
        <div className="grid gap-x-10 gap-y-12 xl:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-6 xl:col-span-2">
            <Switcher label="Time range" value={r} onChange={setR} options={[{ value: "4", label: "4 weeks" }, { value: "12", label: "12 weeks" }, { value: "26", label: "26 weeks" }, ...(today >= jan1 ? [{ value: "year" as const, label: `${PLAN_YEAR}` }] : [])]} />
            <p className="text-lg"><strong>{total}</strong> things done on <strong>{activeDays}</strong> {activeDays === 1 ? "day" : "days"}{busiest?.value ? <>. Busiest week began <strong>{busiest.label}</strong>.</> : "."}</p>
          </div>
          <Chart title="Things done each week"><TrendChart data={activity} name="Things done" /></Chart>
          <Chart title="Habit consistency each week">{habits.length ? <TrendChart kind="line" unit="%" max={100} data={weeklyConsistency(ws, from, today)} name="Consistency" /> : <p>Add a habit to see this.</p>}</Chart>
          <Chart title="When you get things done"><TrendChart data={weekdayPattern(ws, from, today)} name="Things done" /></Chart>
          {hasTime ? <Chart title="Hours logged each week"><TrendChart data={weeklyHours(ws, from, today)} name="Time logged" unit="h" /></Chart> : <div className="hidden xl:block" />}
        </div>
      )}
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-12">
        {ws.goals.length > 0 && <Section title="Goal progress">
          <p className="mb-4 max-w-prose">Each goal uses its own yardstick, so these figures aren&apos;t comparable with one another.</p>
          <ul className="panel divide-y-2 divide-ink">{measured.map(({ g, p }) => (
            <li key={g.id} className="grid items-center gap-x-6 gap-y-2 p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_9rem]">
              <div><Link href={`/goals/${g.id}`} className="font-semibold hover:underline">{g.title}</Link><p className="data text-muted">{PROGRESS_LABEL[g.progress_type]}: {p.detail}</p></div>
              <ProgressBar percent={p.percent} label={g.title} /><p className="md:text-right">{p.percent === null ? "No data" : <><strong>{p.percent}%</strong> {p.word}</>}</p>
            </li>
          ))}</ul>
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">{Object.entries(STATUS_LABEL).map(([s, l]) => <div key={s} className="flex items-baseline gap-2"><dd className="display text-2xl">{ws.goals.filter((g) => g.status === s).length}</dd><dt>{l}</dt></div>)}</dl>
        </Section>}
        {habits.length > 0 && <Section title="Habit records">
          <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label="Habit records table"><table className="w-full min-w-2xl text-left">
            <thead><tr className="border-b-2 border-ink">{["Habit", "Current streak", "Longest", "Completed", "7 days", "30 days"].map((t, i) => <th key={t} scope="col" className={i ? "p-3 text-right" : "p-3"}>{t}</th>)}</tr></thead>
            <tbody>{habits.map((h) => { const d = habitData(ws, h); const s = habitStats(d, today); const u = s.kind === "week" ? "wk" : "";
              return <tr key={h.id} className="border-b border-line last:border-0"><th scope="row" className="p-3 font-semibold">{h.name}<span className="data block font-normal text-muted">{h.status === "paused" ? "Paused" : describeSchedule(scheduleOn(d, today))}</span></th>
                {[`${s.current} ${u}`, `${s.longest} ${u}`, s.total, s.week === null ? "New" : `${s.week}%`, s.month === null ? "New" : `${s.month}%`].map((v, i) => <td key={i} className="data p-3 text-right">{v}</td>)}</tr>; })}</tbody>
          </table></div>
        </Section>}
        <Review />
      </div>
    </>
  );
}
const Chart = ({ title, children }: { title: string; children: ReactNode }) => <Section title={title}><div className="panel p-4">{children}</div></Section>;

/** A short written review per month, so the numbers come with a reason. */
function Review() {
  const { ws, today, commit } = useWorkspace();
  const [month, setMonth] = useState<ISODate>(`${today.slice(0, 7)}-01`);
  const key = month.slice(0, 7);
  const r = ws.reflections.find((x) => x.month === key);
  const text = z.string().trim().max(5000, "Keep this under 5,000 characters");
  return (
    <Section title="Monthly review" action={<MonthNav month={month} onChange={setMonth} today={today} />}>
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
    </Section>
  );
}
