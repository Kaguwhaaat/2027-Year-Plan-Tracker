"use client";

import Link from "next/link";
import { fmt } from "@/lib/dates";
import { categoryOf } from "@/lib/hierarchy";
import { goalProgress, nextMilestone } from "@/lib/progress";
import type { Goal } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { STATUS_LABEL } from "./forms/entity-forms";
import { hue, inkOn } from "@/lib/theme";
import { ProgressReadout } from "./ui";

export function GoalCard({ goal }: { goal: Goal }) {
  const { ws, today } = useWorkspace();
  const cat = categoryOf(ws, goal);
  const next = nextMilestone(ws, goal.id);
  const color = cat?.color ?? "#6B6355";
  return (
    <article className="panel leans relative flex flex-col has-[a:hover]:bg-field" onPointerMove={(e) => {
      const b = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--lean-x", (((e.clientX - b.left) / b.width) * 2 - 1).toFixed(2));
      e.currentTarget.style.setProperty("--lean-y", (((e.clientY - b.top) / b.height) * 2 - 1).toFixed(2));
    }}>
      <p className="data flex justify-between gap-3 border-b-2 border-ink px-4 py-1.5" style={{ background: hue(color), color: inkOn(color) }}>
        <span className="truncate">{cat?.name ?? "No category"}</span><span className="shrink-0">{STATUS_LABEL[goal.status]}</span>
      </p>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-xl leading-snug font-bold"><Link href={`/goals/${goal.id}`} className="after:absolute after:inset-0">{goal.title}</Link></h3>
        {goal.description && <p className="mt-1 line-clamp-2 text-muted">{goal.description}</p>}
        <div className="mt-auto pt-5"><ProgressReadout p={goalProgress(ws, goal, today)} title={goal.title} /></div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
          {goal.target_date && <><dt className="text-muted">Target</dt><dd>{fmt(goal.target_date)}</dd></>}
          {next && <><dt className="text-muted">Next</dt><dd className="truncate">{next.title}{next.target_date && `, ${fmt(next.target_date, "d MMM")}`}</dd></>}
        </dl>
      </div>
    </article>
  );
}
