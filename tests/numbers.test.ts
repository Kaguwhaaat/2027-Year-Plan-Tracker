import { describe, expect, it } from "vitest";
import * as act from "@/lib/actions";
import { addDays, range } from "@/lib/dates";
import { habitData } from "@/lib/habits";
import * as n from "@/lib/numbers";
import { applyOps, emptyWorkspace, type Op } from "@/lib/ops";
import { goalProgress } from "@/lib/progress";
import { sampleWorkspace } from "@/lib/sample";
import type { HabitLog, Profile, Workspace } from "@/lib/types";

const TODAY = "2027-06-16"; // a Wednesday
const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };
const build = (...ops: Op[][]) => applyOps(emptyWorkspace(profile), ops.flat());
const ticks = (habit_id: string, days: string[]): HabitLog[] => days.map((d) => ({ id: habit_id + d, habit_id, log_date: d, completed: true, value: null, note: "" }));
const DAILY = { frequency: "daily" as const, weekdays: [], times_per_week: null, interval_days: null };
const WEEKLY = { ...DAILY, frequency: "weekly_target" as const, times_per_week: 2 };

/** Category a > goal g (milestones) > sub-goal s (habits, daily habit h). Category b > goal t (time). One loose task. */
function plan(): Workspace {
  const ws = build(
    act.createCategory({ id: "a", name: "A" }), act.createCategory({ id: "b", name: "B" }),
    act.createGoal({ id: "g", title: "G", category_id: "a", progress_type: "milestones" }, TODAY),
    act.createGoal({ id: "s", title: "S", parent_goal_id: "g", progress_type: "habits" }, TODAY),
    act.createGoal({ id: "t", title: "T", category_id: "b", progress_type: "time", target_value: 10 }, TODAY),
    act.createMilestone({ id: "m1", title: "M1", goal_id: "g", completed_on: "2027-05-10" }),
    act.createMilestone({ id: "m2", title: "M2", goal_id: "g", target_date: "2027-06-01" }),
    act.createMilestone({ id: "m3", title: "M3", goal_id: "g", target_date: "2027-07-01" }),
    act.createMilestone({ id: "m4", title: "M4", goal_id: "g" }),
    act.createTask({ id: "x", title: "X", milestone_id: "m2", completed_on: "2027-06-02" }),
    act.createTask({ id: "y", title: "Y", completed_on: "2027-06-03" }),
    act.createHabit({ id: "h", name: "H", goal_id: "s", start_date: "2027-06-07" }, DAILY, "2027-06-07"),
  );
  ws.habit_logs = ticks("h", ["2027-06-07", "2027-06-08", "2027-06-10"]);
  ws.progress_logs = [["2027-04-30", 60], ["2027-05-20", 90], ["2027-06-15", 150]].map(([d, amount]) => ({ id: String(d), goal_id: "t", kind: "time" as const, log_date: String(d), amount: Number(amount), note: "", created_at: `${d}T12:00:00Z` }));
  return ws;
}
const f = (p: Partial<n.NumberFilters>) => ({ ...n.NO_FILTERS, ...p });

describe("filters in the address", () => {
  it("survive a round trip and leave defaults out", () => {
    const full = f({ range: "custom", from: "2027-02-01", to: "2027-03-01", category: "a", goal: "g", habit: "h", type: "time" });
    expect(n.readFilters(new URLSearchParams(n.writeFilters(full)))).toEqual(full);
    expect(n.writeFilters(n.NO_FILTERS)).toBe("");
    expect(n.writeFilters(f({ from: "2027-02-01" }))).toBe("");
  });
  it("ignore anything unrecognised", () => {
    expect(n.readFilters(new URLSearchParams("range=99&type=constructor&from=2027-02-30&to=nope"))).toEqual(n.NO_FILTERS);
  });
  it("drop choices that are gone or contradict a wider filter", () => {
    expect(n.tidyFilters(plan(), f({ category: "zz", goal: "zz", habit: "zz" }))).toEqual(n.NO_FILTERS);
    expect(n.tidyFilters(plan(), f({ category: "b", goal: "g", habit: "h" }))).toEqual(f({ category: "b" }));
    expect(n.tidyFilters(plan(), f({ goal: "g", habit: "h" }))).toEqual(f({ goal: "g", habit: "h" }));
  });
});

describe("date range", () => {
  it("presets are whole weeks ending with this one", () => {
    expect(n.resolveRange(f({ range: "4" }), TODAY)).toEqual({ from: "2027-05-24", to: TODAY });
  });
  it("the year starts on 1 January and stops on 31 December", () => {
    expect(n.resolveRange(f({ range: "year" }), TODAY)).toEqual({ from: "2027-01-01", to: TODAY });
    expect(n.resolveRange(f({ range: "year" }), "2028-02-01").to).toBe("2027-12-31");
    expect(n.resolveRange(f({ range: "year" }), "2026-12-31").to).toBe("2026-12-31");
  });
  it("custom dates can be reversed, unfinished or absurd", () => {
    const r = (from: string, to: string) => n.resolveRange(f({ range: "custom", from, to }), TODAY);
    expect(r("2027-03-01", "2027-02-01")).toEqual({ from: "2027-02-01", to: "2027-03-01" });
    expect(r("0002-01-01", "2099-01-01")).toEqual({ from: addDays(TODAY, -1095), to: TODAY });
    expect(r("", "")).toEqual(n.resolveRange(f({}), TODAY));
  });
});

describe("scope", () => {
  const ids = (ws: Workspace) => [ws.goals, ws.milestones, ws.tasks, ws.habits].map((x) => x.map((y) => y.id));
  it("a category brings sub-goals and the work under them", () => {
    expect(ids(n.scopeTo(plan(), { category: "a" }))).toEqual([["g", "s"], ["m1", "m2", "m3", "m4"], ["x"], ["h"]]);
    expect(n.scopeTo(plan(), { category: "a" }).progress_logs).toHaveLength(0);
  });
  it("no category holds only loose work", () => expect(ids(n.scopeTo(plan(), { category: "none" }))).toEqual([[], [], ["y"], []]));
  it("a goal brings its sub-goals, and a progress type only its own goals", () => {
    expect(ids(n.scopeTo(plan(), { goal: "g" }))[0]).toEqual(["g", "s"]);
    expect(ids(n.scopeTo(plan(), { type: "time" }))).toEqual([["t"], [], [], []]);
  });
  it("categories add up to the whole plan", () => {
    const ws = plan(), u = n.unitMap(ws, TODAY);
    const rows = n.categoryBreakdown(ws, n.NO_FILTERS, u, "2027-01-01", TODAY, TODAY);
    const all = n.periodStats(ws, u, "2027-01-01", TODAY, TODAY);
    expect(rows.map((r) => r.name)).toEqual(["A", "B", "No category"]);
    for (const k of ["things", "sessions", "tasks", "milestones", "entries", "hours"] as const) expect(rows.reduce((s, r) => s + r.stats[k], 0)).toBe(all[k]);
  });
  it("a habit filter leaves only that habit's sessions", () => {
    const rows = n.categoryBreakdown(plan(), f({ habit: "h" }), n.unitMap(plan(), TODAY), "2027-01-01", TODAY, TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0].stats).toMatchObject({ things: 3, sessions: 3, tasks: 0, milestones: 0 });
  });
});

describe("summaries", () => {
  it("count each measure on its own", () => {
    const ws = plan();
    expect(n.monthStats(ws, n.unitMap(ws, TODAY), "2027-06", TODAY)).toEqual({ things: 6, activeDays: 6, sessions: 3, tasks: 2, milestones: 0, goals: 0, entries: 1, hours: 2.5, consistency: 33 });
    expect(n.monthStats(ws, n.unitMap(ws, TODAY), "2027-07", TODAY)).toBeNull();
    expect(n.monthStats(ws, n.unitMap(ws, TODAY), "2027-05", TODAY)?.consistency).toBeNull();
  });
  it("months tile the year without gaps or overlaps", () => {
    const days = n.yearMonths(2027).flatMap((m) => range(`${m}-01`, n.monthEnd(m)));
    expect(days).toHaveLength(365);
    expect(new Set(days).size).toBe(365);
    expect(n.monthEnd("2028-02")).toBe("2028-02-29");
  });
  it("weekly bars add up to the range total, even when it starts mid-week", () => {
    const ws = plan(), u = n.unitMap(ws, TODAY);
    for (const from of ["2027-06-03", "2027-04-30", "2027-06-08"])
      expect(n.weeklyNumbers(ws, u, from, TODAY, TODAY).reduce((s, w) => s + w.things, 0)).toBe(n.periodStats(ws, u, from, TODAY, TODAY).things);
  });
  it("a week that spans two months is judged once, where it ends", () => {
    const ws = build(act.createHabit({ id: "w", name: "W", start_date: "2027-03-29" }, WEEKLY, "2027-03-29")); // Mon 29 Mar to Sun 4 Apr
    ws.habit_logs = ticks("w", ["2027-03-29", "2027-03-30"]);
    const u = n.unitMap(ws, "2027-04-05");
    expect(n.monthStats(ws, u, "2027-03", "2027-04-05")?.consistency).toBeNull();
    expect(n.monthStats(ws, u, "2027-04", "2027-04-05")?.consistency).toBe(100);
  });
});

describe("heatmap days", () => {
  it("tell missed, unscheduled, paused and open apart", () => {
    const ws = build(act.createHabit({ id: "h", name: "H", start_date: "2027-06-07" }, { ...DAILY, frequency: "weekdays", weekdays: [1, 2, 3] }, "2027-06-07"));
    ws.habit_logs = ticks("h", ["2027-06-07", "2027-06-11"]);
    ws.habit_pauses = [{ id: "p", habit_id: "h", start_date: "2027-06-14", end_date: "2027-06-15" }];
    const d = habitData(ws, ws.habits[0]);
    const at = (x: string) => n.dayState(d, x, TODAY);
    expect([at("2027-06-06"), at("2027-06-07"), at("2027-06-08"), at("2027-06-10"), at("2027-06-11"), at("2027-06-14"), at(TODAY), at("2027-06-17")])
      .toEqual(["outside", "done", "missed", "off", "done", "paused", "open", "outside"]);
  });
  it("never call a day missed under a weekly target", () => {
    const ws = build(act.createHabit({ id: "w", name: "W", start_date: "2027-06-07" }, WEEKLY, "2027-06-07"));
    expect(n.dayState(habitData(ws, ws.habits[0]), "2027-06-08", TODAY)).toBe("free");
  });
});

describe("goal progress over time", () => {
  it("starts at the first record, never at an invented zero", () => {
    const ws = plan(), u = n.unitMap(ws, TODAY), t = ws.goals.find((g) => g.id === "t")!;
    expect(n.firstRecord(ws, t, u)).toBe("2027-04-30");
    expect(n.progressOn(ws, t, u, "2027-04-29", TODAY)).toBeNull();
    const h = n.progressHistory(ws, t, u, "2027-01-01", TODAY, TODAY);
    expect(h[0]).toEqual({ date: "2027-04-30", label: "30 Apr", value: 10 });
    expect(h.at(-1)?.value).toBe(50);
    expect(n.progressHistory(ws, t, u, "2027-01-01", "2027-04-01", TODAY)).toEqual([]);
  });
  it("ends on the same figure the goal itself shows, for every progress type", () => {
    for (const today of ["2026-12-31", "2027-03-10"]) {
      const ws = sampleWorkspace(profile, today), u = n.unitMap(ws, today);
      for (const g of ws.goals) expect([g.title, n.progressHistory(ws, g, u, addDays(today, -60), today, today).at(-1)?.value]).toEqual([g.title, goalProgress(ws, g, today).percent]);
    }
  });
});

it("the milestone timeline keeps the past in range and everything still to do", () => {
  const t = (from: string) => n.milestoneTimeline(plan(), from, TODAY, TODAY).map((i) => [i.m.id, i.state]);
  expect(t("2027-05-01")).toEqual([["m1", "done"], ["m2", "overdue"], ["m3", "upcoming"], ["m4", "undated"]]);
  expect(t("2027-06-01").map(([id]) => id)).toEqual(["m2", "m3", "m4"]);
});
