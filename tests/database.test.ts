import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import * as act from "@/lib/actions";
import { applyOps, emptyWorkspace, type Op } from "@/lib/ops";
import { MODES, ownToText, SCHEMES, START } from "@/lib/theme";
import { TABLES, type Profile, type TableName, type Workspace } from "@/lib/types";

/** Runs the real migrations on real Postgres, with a stand-in for Supabase's auth schema and roles. */
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const db = new PGlite();
const AUTH_STUB = `
  create role anon; create role authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public to anon, authenticated;`;

const as = async <T,>(user: string | null, fn: () => Promise<T>): Promise<T> => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
};
const run = async (op: Op) => {
  if (op.t === "profile") return;
  if (op.t === "delete") return db.query(`delete from public.${op.table} where id = $1`, [op.id]);
  const row = (op.t === "insert" ? op.row : op.patch) as Record<string, unknown>;
  const cols = Object.keys(row);
  const vals = cols.map((c) => row[c]);
  return op.t === "insert"
    ? db.query(`insert into public.${op.table} (${cols.join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")})`, vals)
    : db.query(`update public.${op.table} set ${cols.map((c, i) => `${c} = $${i + 1}`).join(",")} where id = $${cols.length + 1}`, [...vals, op.id]);
};
const count = async (t: TableName) => (await db.query<{ n: number }>(`select count(*)::int n from public.${t}`)).rows[0].n;

const T = "2027-06-15";
const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [CAT, G1, G2, MS, TASK, HAB] = [1, 2, 3, 4, 5, 6].map(id);
const ops: Op[] = [
  ...act.createCategory({ id: CAT, name: "Health" }),
  ...act.createGoal({ id: G1, title: "Marathon", category_id: CAT, target_value: 42.2, start_date: T, target_date: T }, T),
  ...act.createGoal({ id: G2, title: "10k", parent_goal_id: G1 }, T),
  ...act.createMilestone({ id: MS, title: "Plan", goal_id: G1 }),
  ...act.createTask({ id: TASK, title: "Buy shoes", milestone_id: MS }),
  ...act.createHabit({ id: HAB, name: "Run", start_date: T, goal_id: G1, reminder_time: "07:30" }, { frequency: "weekdays", weekdays: [1, 3], times_per_week: null, interval_days: null }, T),
  ...act.linkRelated({ type: "task", id: TASK }, { type: "habit", id: HAB }),
  { t: "insert", table: "notes", row: { id: id(7), goal_id: G1, note_date: T, prompt: "", body: "On a goal", created_at: `${T}T12:00:00Z` } },
  { t: "insert", table: "notes", row: { id: id(8), goal_id: null, note_date: T, prompt: "What went well this week?", body: "On its own", created_at: `${T}T12:00:00Z` } },
];

beforeAll(async () => {
  await db.exec(AUTH_STUB);
  for (const f of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  await db.query("insert into auth.users values ($1, $2), ($3, '{}')", [A, { display_name: "Ana" }, B]);
  await as(A, async () => { for (const op of ops) await run(op); });
});

describe("migration", () => {
  it("accepts every row the app writes and creates profiles on sign-up", async () => {
    await as(A, async () => {
      expect(await count("goals")).toBe(2);
      expect((await db.query("select display_name from public.profiles")).rows).toEqual([{ display_name: "Ana" }]);
    });
  });
  it("returns every column the app's types expect", async () => {
    await as(A, async () => {
      for (const op of ops) if (op.t === "insert") {
        const { fields } = await db.query(`select * from public.${op.table} limit 0`);
        expect(fields.map((f) => f.name)).toEqual(expect.arrayContaining(Object.keys(op.row)));
      }
    });
  });
});

describe("the look", () => {
  it("starts as the original and keeps what its owner picks", async () => {
    const look = async () => (await db.query("select theme_mode, theme_scheme from public.profiles")).rows;
    await as(A, async () => {
      expect(await look()).toEqual([{ theme_mode: "light", theme_scheme: "construction" }]);
      for (const { value: theme_mode } of MODES) for (const { value: theme_scheme } of SCHEMES) {
        await db.query("update public.profiles set theme_mode = $1, theme_scheme = $2", [theme_mode, theme_scheme]);
        expect(await look()).toEqual([{ theme_mode, theme_scheme }]);
      }
    });
    await as(A, async () => {
      await db.query("update public.profiles set theme_scheme = 'custom', theme_custom = $1", [ownToText(START.blueprint)]);
      expect((await db.query("select theme_custom from public.profiles")).rows).toEqual([{ theme_custom: "1f4fbf-f5a24a-e9eff7" }]);
    });
    await as(B, async () => expect((await db.query("select theme_custom from public.profiles")).rows).toEqual([{ theme_custom: null }]));
    await as(B, async () => expect(await look()).toEqual([{ theme_mode: "light", theme_scheme: "construction" }]));
  });
});

describe("row level security", () => {
  it("is on for every table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });
  it("hides one user's rows from another", async () => {
    await as(B, async () => {
      for (const t of TABLES) expect(await count(t)).toBe(0);
      expect((await db.query("update public.goals set title = 'x' returning id")).rows).toEqual([]);
      expect((await db.query("delete from public.goals returning id")).rows).toEqual([]);
    });
  });
  it("blocks anonymous access", async () => {
    await expect(as(null, () => count("goals"))).rejects.toThrow(/permission denied/);
  });
  it("stops a user writing as someone else or attaching to their goals", async () => {
    await expect(as(B, () => db.query("insert into public.goals (user_id, title) values ($1, 'x')", [A]))).rejects.toThrow(/row-level security/);
    await expect(as(B, () => db.query("insert into public.tasks (title, goal_id) values ('x', $1)", [G1]))).rejects.toThrow(/foreign key/);
  });
});

describe("reflections", () => {
  const mine = id(90);
  it("can be edited, moved to a goal, moved off it, and deleted by their owner", async () => {
    await as(A, async () => {
      await run({ t: "insert", table: "notes", row: { id: mine, goal_id: null, note_date: T, prompt: "", body: "First", created_at: `${T}T12:00:00Z` } });
      await run({ t: "patch", table: "notes", id: mine, patch: { goal_id: G1, note_date: "2027-06-01", prompt: "What did I learn?", body: "Second" } });
      expect((await db.query("select goal_id, note_date::text, prompt, body from public.notes where id = $1", [mine])).rows).toEqual([{ goal_id: G1, note_date: "2027-06-01", prompt: "What did I learn?", body: "Second" }]);
      await run({ t: "patch", table: "notes", id: mine, patch: { goal_id: null } });
    });
  });
  it("can't be read, changed or deleted by anyone else, or attached to another person's goal", async () => {
    await as(B, async () => {
      expect((await db.query("select id from public.notes")).rows).toEqual([]);
      expect((await db.query("update public.notes set body = 'x' returning id")).rows).toEqual([]);
      expect((await db.query("delete from public.notes returning id")).rows).toEqual([]);
    });
    await expect(as(B, () => db.query("insert into public.notes (goal_id, note_date, body) values ($1, $2, 'x')", [G1, T]))).rejects.toThrow(/foreign key/);
    await as(A, async () => { expect((await db.query("delete from public.notes where id = $1 returning body", [mine])).rows).toEqual([{ body: "Second" }]); });
  });
  it("must have text, within the limits the form sets", async () => {
    const add = (body: string, prompt = "") => as(A, () => db.query("insert into public.notes (note_date, body, prompt) values ($1, $2, $3)", [T, body, prompt]));
    await expect(add("  ")).rejects.toThrow(/check constraint/);
    await expect(add("x".repeat(5001))).rejects.toThrow(/check constraint/);
    await expect(add("x", "q".repeat(201))).rejects.toThrow(/check constraint/);
  });
});

describe("constraints", () => {
  const bad = (sql: string, p: unknown[] = []) => expect(as(A, () => db.query(sql, p))).rejects.toThrow();
  it("rejects loops, double parents and duplicate links", async () => {
    await bad("update public.goals set parent_goal_id = $1, category_id = null where id = $2", [G2, G1]);
    await bad("update public.goals set category_id = $1 where id = $2", [CAT, G2]);
    await bad("insert into public.map_links (source_type, source_id, target_type, target_id) values ('habit',$1,'task',$2)", [HAB, TASK]);
  });
  it("rejects invalid values", async () => {
    await bad("insert into public.goals (title, start_date, target_date) values ('x','2027-02-01','2027-01-01')");
    await bad("insert into public.goals (title) values ('   ')");
    await bad("insert into public.progress_logs (goal_id, kind, log_date, amount) values ($1,'percentage','2027-01-01',101)", [G1]);
  });
  it("enforces the form limits on the server too", async () => {
    await bad("insert into public.goals (title, description) values ('x', repeat('a', 5001))");
    await bad("insert into public.progress_logs (goal_id, kind, log_date, amount) values ($1,'time','2027-01-01',1441)", [G1]);
    await bad("update public.habits set reminder_time = '29:00'");
    await bad("update public.profiles set timezone = 'x; drop table'");
    await bad("update public.profiles set map_settings = jsonb_build_object('x', repeat('a', 5000))");
    await bad("update public.profiles set theme_mode = 'dim'");
    await bad("update public.profiles set theme_custom = 'red;}-e9b83f-f2ebdd'");
    await bad("update public.profiles set theme_scheme = 'x; drop table'");
    await bad("insert into public.achievement_unlocks (key, unlocked_on) values ('Not A Key', '2027-01-01')");
  });
});

describe("future integrations", () => {
  const INT = id(20);
  const add = "insert into public.integrations (id, user_id, provider, external_account_id) values ($1, $2, 'calendar', 'acct')";
  it("only lets the server create connections and sync history", async () => {
    await expect(as(A, () => db.query(add, [INT, A]))).rejects.toThrow(/permission denied/);
    await db.query(add, [INT, A]); // as the server
    await db.query("insert into public.integration_syncs (user_id, integration_id, status, finished_at) values ($1, $2, 'succeeded', now())", [A, INT]);
    await expect(as(A, () => db.query("update public.integrations set status = 'connected'"))).rejects.toThrow(/permission denied/);
    await expect(as(A, () => db.query("delete from public.integration_syncs"))).rejects.toThrow(/permission denied/);
  });
  it("hides them from everyone else", async () => {
    await as(B, async () => {
      expect((await db.query("select * from public.integrations")).rows).toEqual([]);
      expect((await db.query("select * from public.integration_syncs")).rows).toEqual([]);
      expect((await db.query("delete from public.integrations returning id")).rows).toEqual([]);
    });
  });
  it("never imports a record twice, and keeps it after disconnecting", async () => {
    const log = "insert into public.progress_logs (id, user_id, goal_id, kind, log_date, amount, integration_id, external_id) values ($1, $2, $3, 'time', '2027-01-01', 30, $4, 'run-1')";
    await db.query(log, [id(21), A, G1, INT]);
    await expect(db.query(log, [id(22), A, G1, INT])).rejects.toThrow(/duplicate key/);
    await as(A, async () => {
      await db.query("delete from public.integrations where id = $1", [INT]);
      expect((await db.query("select amount::int, integration_id from public.progress_logs")).rows).toEqual([{ amount: 30, integration_id: null }]);
      expect((await db.query("select * from public.integration_syncs")).rows).toEqual([]);
      await db.query("delete from public.progress_logs where id = $1", [id(21)]);
    });
  });
});

it("dates existing notes in the owner's timezone when upgrading", async () => {
  const old = new PGlite();
  await old.exec(AUTH_STUB);
  const [first, ...later] = readdirSync("supabase/migrations").sort().map((f) => readFileSync(`supabase/migrations/${f}`, "utf8"));
  await old.exec(first);
  await old.query("insert into auth.users values ($1, '{}')", [A]);
  await old.query("update public.profiles set timezone = 'Asia/Manila'");
  await old.query("insert into public.goals (id, user_id, title) values ($1, $2, 'x')", [G1, A]);
  await old.query("insert into public.notes (user_id, goal_id, body, created_at) values ($1, $2, 'late', '2027-03-01T20:00:00Z')", [A, G1]);
  for (const sql of later) await old.exec(sql);
  expect((await old.query("select note_date::text, body from public.notes")).rows).toEqual([{ note_date: "2027-03-02", body: "late" }]);
});

it("deleting a goal leaves the database and the on-screen state identical", async () => {
  const del: Op[] = act.deleteEntity({ type: "goal", id: G1 });
  const local = applyOps(applyOps(emptyWorkspace({ id: A } as Profile), ops), del) as Workspace;
  await as(A, async () => {
    for (const op of del) await run(op);
    for (const t of TABLES) expect([t, await count(t)]).toEqual([t, local[t].length]);
    expect((await db.query("select goal_id from public.habits")).rows).toEqual([{ goal_id: null }]);
    expect((await db.query("select parent_goal_id from public.goals")).rows).toEqual([{ parent_goal_id: null }]);
  });
});
