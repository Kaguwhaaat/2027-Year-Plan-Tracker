"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { uid, updateGoal } from "@/lib/actions";
import { addDays, daysBetween, fmt, relativeDay } from "@/lib/dates";
import { categoryOf } from "@/lib/hierarchy";
import { byLogOrder, goalHabits, goalProgress, goalTasks, num } from "@/lib/progress";
import type { Goal } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { TrendChart } from "./charts";
import { useComposer } from "./forms/composer";
import { PRIORITIES, STATUS_LABEL } from "./forms/entity-forms";
import { GoalCard } from "./goal-card";
import { HabitRow } from "./habit-row";
import { WorkRow } from "./task-row";
import { AreaField, Button, ButtonLink, Empty, Form, IconButton, inkOn, ProgressReadout, Section } from "./ui";

export function GoalDetail({ id }: { id: string }) {
  const { ws, today, commit } = useWorkspace();
  const c = useComposer();
  const router = useRouter();
  const goal = ws.goals.find((g) => g.id === id);
  if (!goal) return <Empty title="Goal not found" action={<ButtonLink href="/goals">See all goals</ButtonLink>}>It may have been deleted.</Empty>;

  const ref = { type: "goal" as const, id };
  const cat = categoryOf(ws, goal);
  const parent = ws.goals.find((g) => g.id === goal.parent_goal_id);
  const p = goalProgress(ws, goal, today);
  const milestones = ws.milestones.filter((m) => m.goal_id === id).sort((a, b) => (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999"));
  const tasks = goalTasks(ws, id).sort((a, b) => Number(Boolean(a.completed_on)) - Number(Boolean(b.completed_on)) || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const habits = goalHabits(ws, id).filter((h) => h.status !== "archived");
  const subs = ws.goals.filter((g) => g.parent_goal_id === id);
  const logs = ws.progress_logs.filter((l) => l.goal_id === id).sort(byLogOrder).reverse();
  const notes = ws.notes.filter((n) => n.goal_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const activity = ws.activity.filter((a) => a.goal_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12);
  const setStatus = (status: Goal["status"]) => commit(updateGoal(ws, id, { status }, today), { message: `Status set to ${STATUS_LABEL[status].toLowerCase()}`, undo: true });
  const left = goal.target_date && !goal.completed_on ? daysBetween(today, goal.target_date) : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4"><Link href="/goals" className="underline underline-offset-4">Goals</Link>{parent && <> / <Link href={`/goals/${parent.id}`} className="underline underline-offset-4">{parent.title}</Link></>}</nav>
      <header className="mb-8 border-b-4 border-ink pb-6">
        {cat && <p className="data mb-3 inline-block border-2 border-ink px-2 py-0.5" style={{ background: cat.color, color: inkOn(cat.color) }}>{cat.name}</p>}
        <h1 className="display max-w-5xl text-5xl break-words sm:text-6xl xl:text-7xl">{goal.title}</h1>
        {goal.motivation && <p className="mt-4 max-w-prose border-l-8 border-yellow pl-4 text-xl">{goal.motivation}</p>}
        {goal.description && <p className="mt-4 max-w-prose whitespace-pre-wrap">{goal.description}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={() => c.logProgress(goal)}>Log progress</Button>
          <Button variant="outline" onClick={() => c.edit(ref)}><Pencil className="size-4" />Edit</Button>
          {goal.status === "archived" ? <Button variant="outline" onClick={() => setStatus(goal.completed_on ? "completed" : "in_progress")}>Restore</Button>
            : <Button variant="outline" onClick={() => setStatus("archived")}><Archive className="size-4" />Archive</Button>}
          <Button variant="outline" onClick={() => c.remove(ref, () => router.replace("/goals"))}><Trash2 className="size-4" />Delete</Button>
        </div>
      </header>

      <div className="grid gap-x-10 gap-y-12 xl:grid-cols-12">
        <section aria-label="Progress" className="panel self-start p-5 sm:p-7 xl:col-span-7">
          <ProgressReadout p={p} title={goal.title} />
          {p.percent === 100 && goal.status !== "completed" && goal.status !== "archived" && p.word === "complete" && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-yellow p-4"><p className="font-semibold">You&apos;ve reached the target.</p><Button variant="ink" onClick={() => setStatus("completed")}>Mark goal complete</Button></div>
          )}
        </section>
        <dl className="grid grid-cols-[auto_1fr] content-start items-center gap-x-6 gap-y-2.5 xl:col-span-5">
          <dt className="text-muted">Status</dt><dd><label><span className="sr-only">Status</span><select className="input max-w-52" value={goal.status} onChange={(e) => setStatus(e.target.value as Goal["status"])}>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></dd>
          <dt className="text-muted">Priority</dt><dd className="font-semibold">{PRIORITIES.find((x) => x.value === goal.priority)?.label}</dd>
          {goal.start_date && <><dt className="text-muted">Start</dt><dd className="font-semibold">{fmt(goal.start_date)}</dd></>}
          {goal.target_date && <><dt className="text-muted">Target</dt><dd className="font-semibold">{fmt(goal.target_date)}{left !== null && <span className="ml-3 font-normal">{left < 0 ? `${-left} days past` : left === 0 ? "today" : `${left} days left`}</span>}</dd></>}
          {goal.completed_on && <><dt className="text-muted">Completed</dt><dd className="font-semibold">{fmt(goal.completed_on)}</dd></>}
        </dl>

        <Section title="Milestones" className="xl:col-span-6" action={<Button size="sm" variant="outline" onClick={() => c.create("milestone", ref)}><Plus className="size-4" />Milestone</Button>}>
          {milestones.length ? <ul className="panel divide-y-2 divide-ink">{milestones.map((m) => <WorkRow key={m.id} type="milestone" item={m} />)}</ul> : <p>No milestones yet. Add the checkpoints between here and done.</p>}
        </Section>
        <Section title="Tasks" className="xl:col-span-6" action={<Button size="sm" variant="outline" onClick={() => c.create("task", ref)}><Plus className="size-4" />Task</Button>}>
          {tasks.length ? <ul className="panel divide-y-2 divide-ink">{tasks.map((t) => <WorkRow key={t.id} type="task" item={t} />)}</ul> : <p>No tasks yet. What&apos;s the next small step?</p>}
        </Section>
        <Section title="Habits today" className="xl:col-span-6" action={<Button size="sm" variant="outline" onClick={() => c.create("habit", ref)}><Plus className="size-4" />Habit</Button>}>
          {habits.length ? <ul className="panel divide-y-2 divide-ink">{habits.map((h) => <HabitRow key={h.id} habit={h} date={today} />)}</ul> : <p>No linked habits.</p>}
        </Section>
        <Section title="Progress over time" className="xl:col-span-6">
          <History goal={goal} />
          {logs.length > 0 && <ul className="mt-4 max-h-72 overflow-y-auto border-t-2 border-ink">{logs.map((l) => (
            <li key={l.id} className="flex items-center gap-3 border-b border-line py-1.5">
              <span className="data w-24 shrink-0 text-muted">{fmt(l.log_date)}</span><strong className="shrink-0">{l.kind === "percentage" ? `${num(l.amount)}%` : l.kind === "time" ? `${num(l.amount / 60)} h` : `${l.amount > 0 ? "+" : ""}${num(l.amount)}`}</strong>
              <span className="min-w-0 flex-1 truncate">{l.note}</span>
              <IconButton label={`Delete entry from ${fmt(l.log_date)}`} onClick={() => commit([{ t: "delete", table: "progress_logs", id: l.id }], { message: "Entry deleted" })}><Trash2 className="size-4" /></IconButton>
            </li>
          ))}</ul>}
        </Section>
        {subs.length > 0 && <Section title="Sub-goals" className="xl:col-span-12"><div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{subs.map((g) => <GoalCard key={g.id} goal={g} />)}</div></Section>}
        <Section title="Notes" className="xl:col-span-6">
          <Form key={notes.length} schema={z.object({ body: z.string().trim().min(1, "Write something first").max(5000, "Keep this under 5,000 characters") })}
            onValid={(v) => commit([{ t: "insert", table: "notes", row: { id: uid(), goal_id: id, note_date: today, prompt: "", body: v.body, created_at: new Date().toISOString() } }])}>
            <AreaField label="New note" name="body" rows={3} /><Button type="submit" variant="ink" className="justify-self-start">Add note</Button>
          </Form>
          <ul className="mt-4 grid gap-3">{notes.map((n) => (
            <li key={n.id} className="panel flex gap-3 p-4"><div className="min-w-0 flex-1"><p className="break-words whitespace-pre-wrap">{n.body}</p><p className="data mt-1 text-muted">{relativeDay(n.note_date, today)}</p></div>
              <IconButton label="Delete note" onClick={() => commit([{ t: "delete", table: "notes", id: n.id }], { message: "Note deleted" })}><Trash2 className="size-4" /></IconButton></li>
          ))}</ul>
        </Section>
        <Section title="Activity" className="xl:col-span-6">
          {activity.length ? <ul className="border-t-2 border-ink">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4 border-b border-line py-2"><span>{a.title}</span><span className="data shrink-0 text-muted">{relativeDay(a.event_date, today)}</span></li>)}</ul> : <p>Nothing recorded yet.</p>}
        </Section>
      </div>
    </>
  );
}

/** Recalculates progress as it stood at up to 14 points between the start and today. */
function History({ goal }: { goal: Goal }) {
  const { ws, today } = useWorkspace();
  const firstLog = ws.progress_logs.filter((l) => l.goal_id === goal.id).map((l) => l.log_date).sort()[0];
  const start = [goal.start_date, firstLog, goal.created_at.slice(0, 10)].filter((d): d is string => Boolean(d) && d! <= today).sort()[0] ?? today;
  const span = daysBetween(start, today);
  if (span < 2) return <p>A chart appears here after a few days of progress.</p>;
  const n = Math.min(13, span);
  const data = Array.from({ length: n + 1 }, (_, i) => addDays(start, Math.round((span * i) / n))).map((d) => ({ label: fmt(d, "d MMM"), value: goalProgress(ws, goal, today, d).percent }));
  return <div className="panel p-4"><TrendChart kind="line" step={goal.progress_type !== "habits"} unit="%" max={100} height={180} data={data} name={goal.progress_type === "habits" ? "Consistency" : "Progress"} /></div>;
}
