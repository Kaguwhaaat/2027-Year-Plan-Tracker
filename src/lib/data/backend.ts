import { hasSupabase } from "../env";
import { applyOps, emptyWorkspace, type Op } from "../ops";
import { TABLES, type Profile, type TableName, type Workspace } from "../types";
import { supabase } from "./supabase-browser";

export interface Backend {
  mode: "supabase" | "local";
  /** Null means nobody is signed in. */
  load(): Promise<Workspace | null>;
  /** Must be safe to repeat, because failed writes are retried. */
  write(ops: Op[]): Promise<void>;
  signOut(): Promise<void>;
}

const PAGE = 1000;
/** Tables where a second device could create the same logical row first. */
const CONFLICT: Partial<Record<TableName, string>> = {
  habit_logs: "habit_id,log_date", reflections: "user_id,month", achievement_unlocks: "user_id,key",
};

class SupabaseBackend implements Backend {
  mode = "supabase" as const;
  private userId = "";

  async load() {
    const db = supabase();
    const { data, error } = await db.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) throw error;
    if (!data.user) return null;
    this.userId = data.user.id;
    const [profile, ...tables] = await Promise.all([
      db.from("profiles").select("*").eq("id", this.userId).single(),
      ...TABLES.map((t) => this.all(t)),
    ]);
    if (profile.error) throw profile.error;
    return Object.assign(emptyWorkspace(profile.data as Profile), Object.fromEntries(TABLES.map((t, i) => [t, tables[i]]))) as Workspace;
  }

  private async all(table: TableName) {
    const rows: { id: string; created_at?: string }[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase().from(table).select("*").order("id").range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    return rows.sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  }

  async write(ops: Op[]) {
    const results = await Promise.all(
      ops.map((op) => {
        const db = supabase();
        if (op.t === "profile") return db.from("profiles").update(op.patch).eq("id", this.userId);
        if (op.t === "insert")
          return db.from(op.table).upsert(op.row as never, { onConflict: CONFLICT[op.table] ?? "id", ignoreDuplicates: op.table === "achievement_unlocks" });
        if (op.t === "patch") return db.from(op.table).update(op.patch).eq("id", op.id);
        return db.from(op.table).delete().eq("id", op.id);
      }),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
  }

  async signOut() {
    const { error } = await supabase().auth.signOut({ scope: "local" });
    if (error) throw error;
  }
}

export const LOCAL_KEY = "year-under-construction";
class LocalBackend implements Backend {
  mode = "local" as const;
  async load(): Promise<Workspace | null> {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Workspace;
    const ws = { ...emptyWorkspace(saved.profile), ...saved };
    // Plans saved before notes had their own date.
    return { ...ws, notes: ws.notes.map((n) => ({ ...n, note_date: n.note_date ?? n.created_at.slice(0, 10), prompt: n.prompt ?? "" })) };
  }
  async write(ops: Op[]) {
    const ws = await this.load();
    if (ws) localStorage.setItem(LOCAL_KEY, JSON.stringify(applyOps(ws, ops)));
  }
  /** The plan stays in the browser; "signing out" just returns to the start page. */
  async signOut() {}
}
export function startLocal(name: string) {
  if (localStorage.getItem(LOCAL_KEY)) return;
  const profile: Profile = {
    id: "local", display_name: name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, week_starts_on: 1,
    priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {},
  };
  localStorage.setItem(LOCAL_KEY, JSON.stringify(emptyWorkspace(profile)));
}

export const backend: Backend = hasSupabase ? new SupabaseBackend() : new LocalBackend();

/**
 * How many queued writes can go out together. Patches to different rows are independent, and so are
 * deletes from one table. Inserts go one at a time, because a row may refer to the one before it.
 */
export function nextBatch(ops: Op[]): number {
  const first = ops[0];
  // Awards never depend on each other, and a first visit can earn dozens at once.
  const isAward = (op?: Op) => op?.t === "insert" && op.table === "achievement_unlocks";
  if (isAward(first)) return Math.min(8, ops.findIndex((op) => !isAward(op)) >>> 0, ops.length);
  if (first?.t !== "patch" && first?.t !== "delete") return Math.min(1, ops.length);
  const seen = new Set<string>();
  for (const op of ops) {
    if (op.t !== first.t || (op.t === "delete" && op.table !== (first as { table: string }).table) || seen.has(op.id) || seen.size === 8) break;
    seen.add(op.id);
  }
  return seen.size;
}
