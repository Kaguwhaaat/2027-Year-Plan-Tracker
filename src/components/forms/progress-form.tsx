"use client";

import { useState } from "react";
import { z } from "@/lib/zod";
import { logProgress, setDone } from "@/lib/actions";
import { goalProgress, goalTasks, isOpenGoal } from "@/lib/progress";
import type { Goal } from "@/lib/types";
import { useWorkspace } from "../app/workspace-provider";
import { AreaField, Button, CheckBox, Empty, Form, ProgressReadout, SelectField, TextField } from "../ui";

const base = { log_date: z.iso.date("Choose a date"), note: z.string().trim().max(500, "Keep this under 500 characters") };
const n = z.string().trim().min(1, "Enter a number").pipe(z.coerce.number("Enter a number"));
const SCHEMA = {
  numeric: z.object({ ...base, amount: n.pipe(z.number().min(-1e9, "That number is too large").max(1e9, "That number is too large")).refine((v) => v !== 0, "Enter a number other than zero") }),
  percentage: z.object({ ...base, amount: n.pipe(z.number().min(0, "Enter 0 to 100").max(100, "Enter 0 to 100")) }),
  time: z.object({ ...base, amount: n.pipe(z.number().positive("Enter minutes above zero").max(1440, "A day only has 1,440 minutes")) }),
};

/** Shows the right way to record progress for how each goal is measured. */
export function ProgressForm({ goal: fixed, onDone }: { goal?: Goal; onDone: () => void }) {
  const { ws, today, commit } = useWorkspace();
  const open = ws.goals.filter(isOpenGoal);
  const [id, setId] = useState(fixed?.id ?? open[0]?.id);
  const goal = ws.goals.find((g) => g.id === id);
  if (!goal) return <Empty title="No open goals">Add a goal first, then log progress against it here.</Empty>;
  const type = goal.progress_type;
  const items = type === "milestones" ? ws.milestones.filter((m) => m.goal_id === goal.id) : type === "checklist" ? goalTasks(ws, goal.id) : [];

  return (
    <div className="grid gap-5">
      {!fixed && <SelectField label="Goal" name="goal" value={id} onChange={(e) => setId(e.target.value)} options={open.map((g) => ({ value: g.id, label: g.title }))} />}
      <ProgressReadout p={goalProgress(ws, goal, today)} title={goal.title} />
      {(type === "numeric" || type === "percentage" || type === "time") && (
        <Form key={goal.id} schema={SCHEMA[type]} className="@md:grid-cols-2" onValid={(v) => {
          if (v.log_date > today) return "Progress can only be logged for today or earlier.";
          commit(logProgress(ws, goal, { kind: type, ...v }, today), { message: "Progress logged" });
          onDone();
        }}>
          <TextField name="amount" inputMode="decimal" autoFocus
            label={type === "numeric" ? `Amount to add${goal.unit ? ` (${goal.unit})` : ""}` : type === "percentage" ? "Progress now (%)" : "Minutes spent"}
            hint={type === "numeric" ? "Use a minus sign to correct a mistake." : undefined} />
          <TextField type="date" label="Date" name="log_date" defaultValue={today} max={today} />
          <AreaField className="@md:col-span-2" label="Note (optional)" name="note" rows={2} />
          <div className="flex justify-end @md:col-span-2"><Button type="submit">Log progress</Button></div>
        </Form>
      )}
      {(type === "milestones" || type === "checklist") && (items.length ? (
        <ul className="panel divide-y-2 divide-ink">
          {items.map((x) => (
            <li key={x.id} className="flex items-center gap-3 p-2.5">
              <CheckBox checked={Boolean(x.completed_on)} label={`Mark ${x.title} complete`}
                onChange={(v) => commit(setDone(ws, type === "milestones" ? "milestone" : "task", x.id, v, today))} />
              {x.title}
            </li>
          ))}
        </ul>
      ) : <p>This goal is measured by {type === "milestones" ? "milestones" : "tasks"}. Add one on the goal page to start moving the bar.</p>)}
      {type === "habits" && <p>This goal follows its linked habits. Tick them off in the Daily Tracker and the figure updates by itself.</p>}
    </div>
  );
}
