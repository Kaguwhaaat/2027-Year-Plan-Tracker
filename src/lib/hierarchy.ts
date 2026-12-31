import type { Category, Goal, Habit, MapFields, MapLink, Milestone, NodeType, Task, Workspace } from "./types";

export type Entity = Category | Goal | Milestone | Task | Habit;
export type NodeRef = { type: NodeType; id: string };
export type ParentRef = NodeRef | "year" | null; // null = detached from the map's tree
export const TABLE_OF = { category: "categories", goal: "goals", milestone: "milestones", task: "tasks", habit: "habits" } as const;
export const TYPE_LABEL: Record<NodeType, string> = {
  category: "Category", goal: "Goal", milestone: "Milestone", task: "Task", habit: "Habit",
};
export const keyOf = (r: NodeRef | "year") => (r === "year" ? "year" : `${r.type}:${r.id}`);
export const refOf = (key: string): NodeRef | "year" => {
  if (key === "year") return "year";
  const [type, id] = key.split(":");
  return { type: type as NodeType, id };
};
export const findEntity = (ws: Workspace, r: NodeRef): Entity | undefined =>
  (ws[TABLE_OF[r.type]] as Entity[]).find((e) => e.id === r.id);
export const titleOf = (e: Entity) => ("title" in e ? e.title : e.name);
export const typeLabel = (r: NodeRef, e?: Entity) =>
  r.type === "milestone" && (e as Milestone | undefined)?.kind === "project" ? "Project"
    : r.type === "goal" && (e as Goal | undefined)?.parent_goal_id ? "Sub-goal" : TYPE_LABEL[r.type];

export function parentOf(type: NodeType, e: Entity): ParentRef {
  const top = (e as MapFields).map_linked ? "year" : null;
  if (type === "category") return top;
  if (type === "goal") {
    const g = e as Goal;
    if (g.parent_goal_id) return { type: "goal", id: g.parent_goal_id };
    return g.category_id ? { type: "category", id: g.category_id } : top;
  }
  const x = e as Task;
  if (type !== "milestone" && x.milestone_id) return { type: "milestone", id: x.milestone_id };
  return x.goal_id ? { type: "goal", id: x.goal_id } : top;
}

export interface TreeNode {
  ref: NodeRef;
  key: string;
  entity: Entity;
  parent: string | null;
}
/** Every record on the map with its parent key. */
export function treeNodes(ws: Workspace): TreeNode[] {
  const out: TreeNode[] = [];
  for (const type of ["category", "goal", "milestone", "task", "habit"] as NodeType[])
    for (const e of ws[TABLE_OF[type]] as Entity[]) {
      const p = parentOf(type, e);
      out.push({ ref: { type, id: e.id }, key: `${type}:${e.id}`, entity: e, parent: p && keyOf(p) });
    }
  return out;
}
export function childMap(nodes: TreeNode[]): Map<string, TreeNode[]> {
  const m = new Map<string, TreeNode[]>();
  for (const n of nodes) if (n.parent) m.set(n.parent, [...(m.get(n.parent) ?? []), n]);
  return m;
}

const ALLOWED: Record<NodeType, (NodeType | "year")[]> = {
  category: ["year"],
  goal: ["year", "category", "goal"],
  milestone: ["year", "goal"],
  task: ["year", "goal", "milestone"],
  habit: ["year", "goal", "milestone"],
};
export type Verdict = { ok: true } | { ok: false; reason: string };

/** Can `child` be placed under `parent`? */
export function canParent(ws: Workspace, child: NodeRef, parent: NodeRef | "year"): Verdict {
  const e = findEntity(ws, child);
  if (!e) return { ok: false, reason: "That item no longer exists." };
  if (parent !== "year" && child.id === parent.id) return { ok: false, reason: "An item can't be connected to itself." };
  const ptype = parent === "year" ? "year" : parent.type;
  if (!ALLOWED[child.type].includes(ptype))
    return { ok: false, reason: `A ${TYPE_LABEL[child.type].toLowerCase()} can't sit under ${ptype === "year" ? "the year" : `a ${TYPE_LABEL[ptype].toLowerCase()}`}.` };
  const current = parentOf(child.type, e);
  if (current && keyOf(current) === keyOf(parent)) return { ok: false, reason: "These two are already connected." };
  if (child.type === "goal" && parent !== "year" && parent.type === "goal") {
    const byId = new Map(ws.goals.map((g) => [g.id, g]));
    const seen = new Set<string>();
    for (let g = byId.get(parent.id); g && !seen.has(g.id); g = g.parent_goal_id ? byId.get(g.parent_goal_id) : undefined) {
      if (g.id === child.id) return { ok: false, reason: "That would make a loop: the parent already sits under this goal." };
      seen.add(g.id);
    }
  }
  return { ok: true };
}

export function canLink(ws: Workspace, a: NodeRef, b: NodeRef): Verdict {
  if (a.id === b.id) return { ok: false, reason: "An item can't be linked to itself." };
  if (ws.map_links.some((l) => samePair(l, a.id, b.id))) return { ok: false, reason: "These two are already linked." };
  return { ok: true };
}
export const samePair = (l: MapLink, a: string, b: string) =>
  (l.source_id === a && l.target_id === b) || (l.source_id === b && l.target_id === a);

/** Column changes that move a record under a new parent. */
export function parentPatch(type: NodeType, parent: ParentRef): Record<string, unknown> {
  const p = parent && parent !== "year" ? parent : null;
  const patch: Record<string, unknown> = { map_linked: parent !== null };
  if (type === "goal") {
    patch.category_id = p?.type === "category" ? p.id : null;
    patch.parent_goal_id = p?.type === "goal" ? p.id : null;
  } else if (type === "milestone") patch.goal_id = p?.id ?? null;
  else if (type !== "category") {
    patch.goal_id = p?.type === "goal" ? p.id : null;
    patch.milestone_id = p?.type === "milestone" ? p.id : null;
  }
  return patch;
}

/** Sub-goals inherit their category from the goal above them. */
export function categoryOf(ws: Workspace, goal: Goal | undefined): Category | undefined {
  const seen = new Set<string>();
  let g = goal;
  while (g && !seen.has(g.id)) {
    if (g.category_id) return ws.categories.find((c) => c.id === g!.category_id);
    seen.add(g.id);
    g = ws.goals.find((x) => x.id === g!.parent_goal_id);
  }
}
export function goalOf(ws: Workspace, x: { goal_id: string | null; milestone_id?: string | null }): Goal | undefined {
  const id = x.goal_id ?? ws.milestones.find((m) => m.id === x.milestone_id)?.goal_id;
  return id ? ws.goals.find((g) => g.id === id) : undefined;
}
