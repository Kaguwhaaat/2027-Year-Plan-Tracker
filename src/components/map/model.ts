import { fmt } from "@/lib/dates";
import { describeSchedule, habitData, scheduleOn } from "@/lib/habits";
import { categoryOf, childMap, goalOf, refOf, titleOf, treeNodes, typeLabel, type TreeNode } from "@/lib/hierarchy";
import { goalProgress } from "@/lib/progress";
import type { Category, Goal, Habit, ISODate, Milestone, Task, Workspace } from "@/lib/types";
import { STATUS_LABEL } from "../forms/entity-forms";

export interface Filters { query: string; category: string; status: "open" | "done" | "all" }

export function buildModel(ws: Workspace, today: ISODate, f: Filters) {
  const all = treeNodes(ws);
  const kids = childMap(all);
  const byKey = new Map(all.map((n) => [n.key, n]));

  const hidden = new Set<string>();
  const hide = (key: string) => { for (const k of kids.get(key) ?? []) if (!hidden.has(k.key)) { hidden.add(k.key); hide(k.key); } };
  // Archived goals leave the map with everything under them, unless "Everything" is shown.
  if (f.status !== "all")
    for (const n of all) if ((n.ref.type === "goal" && (n.entity as Goal).status === "archived") || (n.ref.type === "habit" && (n.entity as Habit).status === "archived")) { hidden.add(n.key); hide(n.key); }
  const archived = new Set(hidden);
  // A search looks inside collapsed branches too.
  if (!f.query) {
    if (ws.profile.map_settings.yearCollapsed) hide("year");
    for (const n of all) if (n.entity.map_collapsed) hide(n.key);
  }

  const catOf = (n: TreeNode): Category | undefined => {
    let cur: TreeNode | undefined = n;
    for (let i = 0; cur && i < 50; i++) {
      if (cur.ref.type === "category") return cur.entity as Category;
      cur = cur.parent ? byKey.get(cur.parent) : undefined;
    }
  };
  const color = (n: TreeNode): string => {
    let cur: TreeNode | undefined = n;
    for (let i = 0; cur && i < 50; i++) {
      if (cur.entity.color) return cur.entity.color;
      cur = cur.parent ? byKey.get(cur.parent) : undefined;
    }
    return "#6B6355";
  };
  const q = f.query.trim().toLowerCase();
  const matches = (n: TreeNode) =>
    (!q || titleOf(n.entity).toLowerCase().includes(q)) &&
    (!f.category || catOf(n)?.id === f.category) &&
    (f.status !== "done" || isDone(n));
  const filtering = Boolean(q || f.category || f.status === "done");

  return {
    all, kids, byKey, archived, color, filtering,
    visible: all.filter((n) => !hidden.has(n.key)),
    matches: (n: TreeNode) => !filtering || matches(n),
    describe: (n: TreeNode) => describe(ws, today, n),
  };
}
export type MapModel = ReturnType<typeof buildModel>;

export const isDone = (n: TreeNode) =>
  n.ref.type === "goal" ? (n.entity as Goal).status === "completed" : n.ref.type === "milestone" || n.ref.type === "task" ? Boolean((n.entity as Task).completed_on) : false;

function describe(ws: Workspace, today: ISODate, n: TreeNode) {
  const e = n.entity;
  let meta = "";
  let percent: number | null = null;
  if (n.ref.type === "goal") {
    const g = e as Goal;
    percent = goalProgress(ws, g, today).percent;
    meta = g.status === "in_progress" && percent !== null ? `${percent}%` : STATUS_LABEL[g.status];
  } else if (n.ref.type === "milestone") meta = (e as Milestone).target_date ? fmt((e as Milestone).target_date!, "d MMM") : "";
  else if (n.ref.type === "task") meta = (e as Task).due_date ? fmt((e as Task).due_date!, "d MMM") : "";
  else if (n.ref.type === "habit") {
    const h = e as Habit;
    meta = h.status === "active" ? describeSchedule(scheduleOn(habitData(ws, h), today > h.start_date ? today : h.start_date)) : h.status === "paused" ? "Paused" : "Archived";
  }
  return { title: titleOf(e), label: typeLabel(n.ref, e), meta, percent, done: isDone(n) };
}
export const relatedGoal = (ws: Workspace, n: TreeNode): Goal | undefined =>
  n.ref.type === "goal" ? (n.entity as Goal) : n.ref.type === "category" ? undefined : goalOf(ws, n.entity as Task);
export const parentTitle = (m: MapModel, key: string | null) => (key === null ? "Not connected" : key === "year" ? "2027" : titleOf(m.byKey.get(key)!.entity));
export { categoryOf, refOf };
