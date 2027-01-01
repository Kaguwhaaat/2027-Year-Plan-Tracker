"use client";

import { MessageSquarePlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { logHabit, meetsTarget } from "@/lib/actions";
import { addDays, weekStart } from "@/lib/dates";
import { describeSchedule, habitData, habitStats, scheduleOn } from "@/lib/habits";
import { num } from "@/lib/progress";
import type { Habit, ISODate } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { Button, CheckBox, IconButton } from "./ui";

/** Record one habit for one day: a tick, a number or minutes, plus an optional note. */
export function HabitRow({ habit, date, notes }: { habit: Habit; date: ISODate; notes?: boolean }) {
  const { ws, today, commit } = useWorkspace();
  const d = habitData(ws, habit);
  const log = d.logs.get(date);
  const s = scheduleOn(d, date);
  const stats = habitStats(d, today);
  const [noting, setNoting] = useState(false);
  const save = (v: Parameters<typeof logHabit>[3]) => commit(logHabit(ws, habit, date, v, today));
  const unit = habit.tracking_method === "duration" ? "min" : habit.unit;
  const from = weekStart(date);
  const inWeek = [...d.logs.values()].filter((l) => l.completed && l.log_date >= from && l.log_date <= addDays(from, 6)).length;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = String(new FormData(e.currentTarget).get("value")).trim();
    const value = raw === "" ? null : Number(raw);
    if (value !== null && (!Number.isFinite(value) || value < 0)) return;
    save({ value, completed: meetsTarget(habit, value) });
  };
  return (
    <li className="edged p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <CheckBox checked={log?.completed ?? false} key={date} stamp="Done" label={`${habit.name}: mark done`}
          onChange={(v) => save(v ? { completed: true } : { completed: false, value: null })} />
        <div className="min-w-40 flex-1">
          <p className="font-semibold">{habit.name}</p>
          <p className="data text-muted">
            {s?.frequency === "weekly_target" ? `${inWeek} of ${s.times_per_week} this week` : describeSchedule(s)}
            {stats.current > 0 && <span className="ml-3 text-ink">{stats.current} {stats.kind === "week" ? "week" : "session"} streak</span>}
          </p>
        </div>
        {habit.tracking_method !== "check" && (
          <form onSubmit={submit} className="flex items-center gap-2" key={`${date}-${log?.value ?? ""}`}>
            <label className="data flex items-center gap-2">
              <span className="sr-only">{habit.name} amount</span>
              <input name="value" inputMode="decimal" defaultValue={log?.value ?? ""} className="input w-20! text-right" />
              {unit}{habit.target_value ? ` of ${num(habit.target_value)}` : ""}
            </label>
            <Button type="submit" variant="outline">Save</Button>
          </form>
        )}
        {notes && <IconButton label={`Note for ${habit.name}`} aria-expanded={noting} onClick={() => setNoting(!noting)}><MessageSquarePlus className="size-5" /></IconButton>}
      </div>
      {notes && log?.note && !noting && <p className="mt-2 ml-12 text-sm">{log.note}</p>}
      {noting && (
        <form className="mt-3 ml-12 flex gap-2" onSubmit={(e) => { e.preventDefault(); save({ note: String(new FormData(e.currentTarget).get("note")).trim().slice(0, 500) }); setNoting(false); }}>
          <label className="flex-1"><span className="sr-only">Note</span><input name="note" autoFocus className="input" maxLength={500} defaultValue={log?.note} placeholder="How did it go?" /></label>
          <Button type="submit" variant="ink">Save note</Button>
        </form>
      )}
    </li>
  );
}
