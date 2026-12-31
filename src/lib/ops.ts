import type { Profile, TableName, Tables, Workspace } from "./types";

/** One write. The same list is applied to local state and sent to the backend. */
export type Op =
  | { [K in TableName]: { t: "insert"; table: K; row: Tables[K] } }[TableName]
  | { t: "patch"; table: TableName; id: string; patch: Record<string, unknown> }
  | { t: "delete"; table: TableName; id: string }
  | { t: "profile"; patch: Partial<Profile> };

type Row = { id: string; [k: string]: unknown };
type Raw = Record<TableName, Row[]> & { profile: Profile };

/** Mirrors the foreign-key rules in the migration, so the screen matches the database without a reload. */
const CASCADE: Partial<Record<TableName, { table: TableName; col: string; rule: "delete" | "null" }[]>> = {
  categories: [{ table: "goals", col: "category_id", rule: "null" }],
  goals: [
    { table: "goals", col: "parent_goal_id", rule: "null" },
    { table: "milestones", col: "goal_id", rule: "delete" },
    { table: "tasks", col: "goal_id", rule: "delete" },
    { table: "habits", col: "goal_id", rule: "null" },
    { table: "progress_logs", col: "goal_id", rule: "delete" },
    { table: "notes", col: "goal_id", rule: "delete" },
    { table: "activity", col: "goal_id", rule: "null" },
  ],
  milestones: [
    { table: "tasks", col: "milestone_id", rule: "delete" },
    { table: "habits", col: "milestone_id", rule: "null" },
  ],
  habits: [
    { table: "habit_schedules", col: "habit_id", rule: "delete" },
    { table: "habit_pauses", col: "habit_id", rule: "delete" },
    { table: "habit_logs", col: "habit_id", rule: "delete" },
  ],
};

function remove(ws: Raw, table: TableName, id: string) {
  ws[table] = ws[table].filter((r) => r.id !== id);
  for (const { table: child, col, rule } of CASCADE[table] ?? []) {
    if (rule === "null") ws[child] = ws[child].map((r) => (r[col] === id ? { ...r, [col]: null } : r));
    else for (const r of ws[child].filter((x) => x[col] === id)) remove(ws, child, r.id);
  }
  if (["categories", "goals", "milestones", "tasks", "habits"].includes(table))
    ws.map_links = ws.map_links.filter((l) => l.source_id !== id && l.target_id !== id);
}

export function applyOps(ws: Workspace, ops: Op[]): Workspace {
  const next = { ...ws } as unknown as Raw;
  for (const op of ops) {
    if (op.t === "profile") next.profile = { ...next.profile, ...op.patch };
    else if (op.t === "insert") next[op.table] = [...next[op.table], op.row as unknown as Row];
    else if (op.t === "patch") next[op.table] = next[op.table].map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
    else remove(next, op.table, op.id);
  }
  return next as unknown as Workspace;
}

/** Ops that restore the previous values. Only patches can be undone this way. */
export function invertPatches(ws: Workspace, ops: Op[]): Op[] {
  return ops
    .flatMap((op): Op[] => {
      if (op.t !== "patch") return [];
      const row = (ws as unknown as Raw)[op.table].find((r) => r.id === op.id);
      return row ? [{ ...op, patch: Object.fromEntries(Object.keys(op.patch).map((k) => [k, row[k]])) }] : [];
    })
    .reverse();
}

export function emptyWorkspace(profile: Profile): Workspace {
  return {
    profile, categories: [], goals: [], milestones: [], tasks: [], habits: [], habit_schedules: [], habit_pauses: [],
    habit_logs: [], progress_logs: [], notes: [], activity: [], achievement_unlocks: [], map_links: [], reflections: [],
  };
}
