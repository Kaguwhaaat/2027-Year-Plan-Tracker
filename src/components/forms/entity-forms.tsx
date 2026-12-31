"use client";

import { useState } from "react";
import * as act from "@/lib/actions";
import { canParent, categoryOf, keyOf, parentOf, parentPatch, refOf, TYPE_LABEL, type ParentRef } from "@/lib/hierarchy";
import { PROGRESS_HELP, PROGRESS_LABEL } from "@/lib/progress";
import type { Frequency, Goal, Habit, Milestone, NodeType, ProgressType, Task, TrackingMethod, Workspace } from "@/lib/types";
import { categorySchema, goalSchema, habitSchema, milestoneSchema, taskSchema } from "@/lib/validation";
import { useWorkspace } from "../app/workspace-provider";
import { AreaField, Button, ColorField, cx, Form, SelectField, TextField } from "../ui";

interface Props { id?: string; parent?: ParentRef; onDone: () => void }
export const STATUS_LABEL = { not_started: "Not started", in_progress: "In progress", on_hold: "On hold", completed: "Completed", archived: "Archived" } as const;
export const PRIORITIES = [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }];

/** Only the places this item is allowed to sit, so an invalid hierarchy can't be picked. */
export function parentOptions(ws: Workspace, type: NodeType, id?: string) {
  const current = id ? parentOf(type, (ws[({ category: "categories", goal: "goals", milestone: "milestones", task: "tasks", habit: "habits" } as const)[type]] as Goal[]).find((x) => x.id === id)!) : null;
  const allowed: Record<NodeType, NodeType[]> = { category: [], goal: ["category", "goal"], milestone: ["goal"], task: ["goal", "milestone"], habit: ["goal", "milestone"] };
  const opts = [{ value: "year", label: "2027 (top level)" }];
  for (const t of allowed[type]) {
    const list = t === "category" ? ws.categories.map((c) => ({ id: c.id, label: c.name, hide: false }))
      : t === "goal" ? ws.goals.map((g) => ({ id: g.id, label: g.title, hide: g.status === "archived" }))
        : ws.milestones.map((m) => ({ id: m.id, label: m.title, hide: false }));
    for (const x of list) {
      const here = current && current !== "year" && current.id === x.id;
      if (!here && (x.hide || (id && !canParent(ws, { type, id }, { type: t, id: x.id }).ok))) continue;
      opts.push({ value: `${t}:${x.id}`, label: `${TYPE_LABEL[t]}: ${x.label}` });
    }
  }
  if (id && current === null) opts.push({ value: "none", label: "Not connected" });
  return { opts, value: id ? (current ? keyOf(current) : "none") : undefined };
}
const parse = (v: string): ParentRef => (v === "none" ? null : refOf(v));
const Submit = ({ children }: { children: string }) => <div className="flex justify-end border-t-2 border-ink pt-4"><Button type="submit">{children}</Button></div>;

export function CategoryForm({ id, onDone }: Props) {
  const { ws, commit } = useWorkspace();
  const c = ws.categories.find((x) => x.id === id);
  return (
    <Form schema={categorySchema} onValid={(v) => {
      commit(c ? [{ t: "patch", table: "categories", id: c.id, patch: v }] : act.createCategory(v), { message: c ? "Category saved" : "Category added" });
      onDone();
    }}>
      <TextField label="Name" name="name" defaultValue={c?.name} placeholder="Health and wellbeing" autoFocus />
      <AreaField label="Description (optional)" name="description" defaultValue={c?.description} rows={2} />
      <ColorField label="Colour" name="color" value={c?.color ?? "#D52B26"} />
      <Submit>{c ? "Save category" : "Add category"}</Submit>
    </Form>
  );
}

export function GoalForm({ id, parent, onDone }: Props) {
  const { ws, today, commit } = useWorkspace();
  const g = ws.goals.find((x) => x.id === id);
  const p = parentOptions(ws, "goal", id);
  const [type, setType] = useState<ProgressType>(g?.progress_type ?? ws.profile.default_progress_type);
  return (
    <Form schema={goalSchema} className="@md:grid-cols-2" onValid={(v) => {
      const { parent: to, ...rest } = v;
      const row = { ...rest, target_value: ["numeric", "time"].includes(v.progress_type) ? v.target_value : null, ...parentPatch("goal", parse(to)) };
      commit(g ? act.updateGoal(ws, g.id, row, today) : act.createGoal(row, today), { message: g ? "Goal saved" : "Goal added" });
      onDone();
    }}>
      <TextField className="@md:col-span-2" label="Goal" name="title" defaultValue={g?.title} placeholder="Run a half marathon" autoFocus />
      <AreaField className="@md:col-span-2" label="Why does it matter? (optional)" name="motivation" defaultValue={g?.motivation} rows={2} />
      <SelectField label="Belongs to" name="parent" options={p.opts} defaultValue={p.value ?? (parent ? keyOf(parent) : "year")} />
      <SelectField label="Priority" name="priority" options={PRIORITIES} defaultValue={g?.priority ?? "medium"} />
      <TextField type="date" label="Start date" name="start_date" defaultValue={g?.start_date ?? ""} />
      <TextField type="date" label="Target date" name="target_date" defaultValue={g?.target_date ?? ""} />
      <SelectField className="@md:col-span-2" label="Measure progress by" name="progress_type" value={type} hint={PROGRESS_HELP[type]}
        onChange={(e) => setType(e.target.value as ProgressType)} options={Object.entries(PROGRESS_LABEL).map(([value, label]) => ({ value, label }))} />
      {type === "numeric" && <>
        <TextField label="Target" name="target_value" inputMode="decimal" defaultValue={g?.target_value ?? ""} placeholder="12" />
        <TextField label="Unit" name="unit" defaultValue={g?.unit} placeholder="books" />
      </>}
      {type === "time" && <TextField label="Target hours" name="target_value" inputMode="decimal" defaultValue={g?.target_value ?? ""} placeholder="60" />}
      {g && <SelectField label="Status" name="status" defaultValue={g.status} options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />}
      <AreaField className="@md:col-span-2" label="Description (optional)" name="description" defaultValue={g?.description} />
      <div className="@md:col-span-2"><ColorField label="Colour on the map" name="color" value={g?.color} inherit={`Same as category${g ? ` (${categoryOf(ws, g)?.name ?? "none"})` : ""}`} /></div>
      <div className="@md:col-span-2"><Submit>{g ? "Save goal" : "Add goal"}</Submit></div>
    </Form>
  );
}

export function MilestoneForm({ id, parent, onDone }: Props) {
  const { ws, commit } = useWorkspace();
  const m: Milestone | undefined = ws.milestones.find((x) => x.id === id);
  const p = parentOptions(ws, "milestone", id);
  return (
    <Form schema={milestoneSchema} className="@md:grid-cols-2" onValid={(v) => {
      const { parent: to, ...rest } = v;
      const row = { ...rest, ...parentPatch("milestone", parse(to)) };
      const name = v.kind === "project" ? "Project" : "Milestone";
      commit(m ? [{ t: "patch", table: "milestones", id: m.id, patch: row }] : act.createMilestone(row), { message: `${name} ${m ? "saved" : "added"}` });
      onDone();
    }}>
      <TextField className="@md:col-span-2" label="Name" name="title" defaultValue={m?.title} placeholder="Run 10 km" autoFocus />
      <SelectField label="Type" name="kind" defaultValue={m?.kind ?? "milestone"} hint="A project is a piece of work with its own tasks."
        options={[{ value: "milestone", label: "Milestone" }, { value: "project", label: "Project" }]} />
      <SelectField label="Belongs to" name="parent" options={p.opts} defaultValue={p.value ?? (parent ? keyOf(parent) : "year")} />
      <TextField type="date" label="Target date" name="target_date" defaultValue={m?.target_date ?? ""} />
      <SelectField label="Priority" name="priority" options={PRIORITIES} defaultValue={m?.priority ?? "medium"} />
      <AreaField className="@md:col-span-2" label="Description (optional)" name="description" defaultValue={m?.description} />
      <div className="@md:col-span-2"><ColorField label="Colour on the map" name="color" value={m?.color} inherit="Same as parent" /></div>
      <div className="@md:col-span-2"><Submit>{m ? "Save changes" : "Add to plan"}</Submit></div>
    </Form>
  );
}

export function TaskForm({ id, parent, onDone }: Props) {
  const { ws, commit } = useWorkspace();
  const t: Task | undefined = ws.tasks.find((x) => x.id === id);
  const p = parentOptions(ws, "task", id);
  return (
    <Form schema={taskSchema} className="@md:grid-cols-2" onValid={(v) => {
      const { parent: to, ...rest } = v;
      const row = { ...rest, ...parentPatch("task", parse(to)) };
      commit(t ? [{ t: "patch", table: "tasks", id: t.id, patch: row }] : act.createTask(row), { message: t ? "Task saved" : "Task added" });
      onDone();
    }}>
      <TextField className="@md:col-span-2" label="Task" name="title" defaultValue={t?.title} placeholder="Book a gait check" autoFocus />
      <SelectField className="@md:col-span-2" label="Belongs to" name="parent" options={p.opts} defaultValue={p.value ?? (parent ? keyOf(parent) : "year")} />
      <TextField type="date" label="Due date" name="due_date" defaultValue={t?.due_date ?? ""} />
      <SelectField label="Priority" name="priority" options={PRIORITIES} defaultValue={t?.priority ?? "medium"} />
      <AreaField className="@md:col-span-2" label="Description (optional)" name="description" defaultValue={t?.description} rows={2} />
      <div className="@md:col-span-2"><ColorField label="Colour on the map" name="color" value={t?.color} inherit="Same as parent" /></div>
      <div className="@md:col-span-2"><Submit>{t ? "Save task" : "Add task"}</Submit></div>
    </Form>
  );
}

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]] as const;
export function HabitForm({ id, parent, onDone }: Props) {
  const { ws, today, commit, notify } = useWorkspace();
  const h: Habit | undefined = ws.habits.find((x) => x.id === id);
  const s = ws.habit_schedules.filter((x) => x.habit_id === id).sort((a, b) => a.effective_from.localeCompare(b.effective_from)).at(-1);
  const p = parentOptions(ws, "habit", id);
  const [freq, setFreq] = useState<Frequency>(s?.frequency ?? "daily");
  const [method, setMethod] = useState<TrackingMethod>(h?.tracking_method ?? "check");
  const [remind, setRemind] = useState(Boolean(h?.reminder_time));
  return (
    <Form schema={habitSchema} className="@md:grid-cols-2" onValid={async (v) => {
      const schedule = {
        frequency: v.frequency, weekdays: v.frequency === "weekdays" ? v["weekdays[]"] : [],
        times_per_week: v.frequency === "weekly_target" ? v.times_per_week : null, interval_days: v.frequency === "interval" ? v.interval_days : null,
      };
      const row = {
        name: v.name, description: v.description, start_date: v.start_date, end_date: v.end_date, tracking_method: v.tracking_method,
        target_value: v.tracking_method === "check" ? null : v.target_value, unit: v.tracking_method === "number" ? v.unit : "",
        reminder_time: v.reminder_time, color: v.color, ...parentPatch("habit", parse(v.parent)),
      };
      if (v.reminder_time && typeof Notification !== "undefined" && Notification.permission === "default") {
        const answer = await Notification.requestPermission();
        if (answer !== "granted") notify("Reminders will show inside the app only, because browser notifications are off.");
      }
      commit(h ? act.updateHabit(ws, h, row, schedule, today) : act.createHabit(row, schedule, today), { message: h ? "Habit saved" : "Habit added" });
      onDone();
    }}>
      <TextField className="@md:col-span-2" label="Habit" name="name" defaultValue={h?.name} placeholder="Morning run" autoFocus />
      <SelectField className="@md:col-span-2" label="Supports" name="parent" options={p.opts} defaultValue={p.value ?? (parent ? keyOf(parent) : "year")} />
      <SelectField label="How often" name="frequency" value={freq} onChange={(e) => setFreq(e.target.value as Frequency)}
        hint={h ? "Schedule changes apply from today. Past days keep their old schedule." : undefined}
        options={[{ value: "daily", label: "Every day" }, { value: "weekdays", label: "On chosen days" }, { value: "weekly_target", label: "A number of times a week" }, { value: "interval", label: "Every few days" }]} />
      {freq === "weekdays" && <DayPicker value={s?.weekdays ?? [1, 3, 5]} />}
      {freq === "weekly_target" && <TextField type="number" min={1} max={7} label="Times a week" name="times_per_week" defaultValue={s?.times_per_week ?? 3} hint="Weeks run Monday to Sunday." />}
      {freq === "interval" && <TextField type="number" min={2} max={90} label="Days between sessions" name="interval_days" defaultValue={s?.interval_days ?? 2} />}
      {freq === "daily" && <div className="hidden @md:block" />}
      <TextField type="date" label="Start date" name="start_date" defaultValue={h?.start_date ?? today} />
      <TextField type="date" label="End date (optional)" name="end_date" defaultValue={h?.end_date ?? ""} />
      <SelectField label="Record it as" name="tracking_method" value={method} onChange={(e) => setMethod(e.target.value as TrackingMethod)}
        options={[{ value: "check", label: "Done or not done" }, { value: "number", label: "A number" }, { value: "duration", label: "Minutes spent" }]} />
      {method !== "check" && (
        <div className="grid grid-cols-2 gap-3">
          <TextField label={method === "duration" ? "Minutes to count" : "Amount to count"} name="target_value" inputMode="decimal" defaultValue={h?.target_value ?? ""} />
          {method === "number" && <TextField label="Unit" name="unit" defaultValue={h?.unit} placeholder="pages" />}
        </div>
      )}
      <div className="@md:col-span-2 grid gap-2">
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" className="size-5 accent-red" checked={remind} onChange={(e) => setRemind(e.target.checked)} />Remind me</label>
        {remind ? <TextField className="max-w-48" type="time" label="Reminder time" name="reminder_time" defaultValue={h?.reminder_time ?? "08:00"} /> : <input type="hidden" name="reminder_time" value="" />}
        {remind && <p className="text-sm text-muted">Reminders appear while this app is open in a browser tab.</p>}
      </div>
      <AreaField className="@md:col-span-2" label="Description (optional)" name="description" defaultValue={h?.description} rows={2} />
      <div className="@md:col-span-2"><ColorField label="Colour on the map" name="color" value={h?.color} inherit="Same as parent" /></div>
      <div className="@md:col-span-2"><Submit>{h ? "Save habit" : "Add habit"}</Submit></div>
    </Form>
  );
}
function DayPicker({ value }: { value: number[] }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">Days</legend>
      <div className="flex flex-wrap gap-1">
        {DAYS.map(([label, n]) => (
          <label key={n} className={cx("grid h-11 min-w-10 flex-1 cursor-pointer place-items-center border-2 border-ink bg-field text-sm font-medium has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-mark")}>
            <input type="checkbox" name="weekdays[]" value={n} defaultChecked={value.includes(n)} className="sr-only" />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
