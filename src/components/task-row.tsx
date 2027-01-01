"use client";

import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { setDone } from "@/lib/actions";
import { relativeDay } from "@/lib/dates";
import { goalOf } from "@/lib/hierarchy";
import type { Milestone, Task } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { useComposer } from "./forms/composer";
import { CheckBox, cx, IconButton, Tag } from "./ui";

/** One task, milestone or project with its checkbox and due date. */
export function WorkRow({ type, item, showGoal, actions = true }: { type: "task" | "milestone"; item: Task | Milestone; showGoal?: boolean; actions?: boolean }) {
  const { ws, today, commit } = useWorkspace();
  const c = useComposer();
  const due = "due_date" in item ? item.due_date : item.target_date;
  const goal = goalOf(ws, item);
  const late = due && !item.completed_on && due < today;
  return (
    <li className="edged flex items-center gap-3 p-3">
      <CheckBox checked={Boolean(item.completed_on)} stamp="Done" label={`${item.title}: mark complete`}
        onChange={(v) => commit(setDone(ws, type, item.id, v, today))} />
      <div className="min-w-0 flex-1">
        <p className={cx("font-semibold break-words", item.completed_on && "line-through decoration-2 opacity-70")}>{item.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {item.completed_on ? <span className="data text-muted">Done {relativeDay(item.completed_on, today).toLowerCase()}</span>
            : due && <span className={cx("data", late ? "font-semibold text-danger-ink" : "text-muted")}>{late ? "Due " : ""}{late ? relativeDay(due, today).toLowerCase() : relativeDay(due, today)}</span>}
          {item.priority === "high" && !item.completed_on && <Tag tone="ink">High priority</Tag>}
          {"kind" in item && item.kind === "project" && <Tag>Project</Tag>}
          {showGoal && goal && <Link href={`/goals/${goal.id}`} className="underline decoration-line decoration-2 underline-offset-2 hover:decoration-ink">{goal.title}</Link>}
        </p>
      </div>
      {actions && <div className="flex">
        <IconButton label={`Edit ${item.title}`} onClick={() => c.edit({ type, id: item.id })}><Pencil className="size-4" /></IconButton>
        <IconButton label={`Delete ${item.title}`} onClick={() => c.remove({ type, id: item.id })}><Trash2 className="size-4" /></IconButton>
      </div>}
    </li>
  );
}
