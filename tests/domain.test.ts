import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_RULES, ACHIEVEMENTS, buildAchievements, newUnlocks } from "@/lib/achievements";
import * as act from "@/lib/actions";
import { addDays, range } from "@/lib/dates";
import { canLink, canParent, categoryOf, parentOf, treeNodes, type NodeRef } from "@/lib/hierarchy";
import { nextBatch } from "@/lib/data/backend";
import { sampleWorkspace } from "@/lib/sample";
import { habitData, habitStats } from "@/lib/habits";
import { resolvePositions } from "@/lib/layout";
import { chooseView, mapView } from "@/lib/map-view";
import { applyOps, emptyWorkspace, invertPatches, type Op } from "@/lib/ops";
import { goalProgress } from "@/lib/progress";
import type { Profile, ProgressType, Workspace } from "@/lib/types";
import { BRICKS } from "@/lib/year-wall";

const TODAY = "2027-06-15";
const profile: Profile = {
  id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {},
};
const build = (...ops: Op[][]) => applyOps(emptyWorkspace(profile), ops.flat());
const DAILY = { frequency: "daily" as const, weekdays: [], times_per_week: null, interval_days: null };
const goalOfType = (progress_type: ProgressType, target_value: number | null = null) =>
  act.createGoal({ id: "g", title: "G", progress_type, target_value, unit: "books" }, TODAY);
const entry = (kind: "numeric" | "percentage" | "time", amount: number, log_date = TODAY) => ({ kind, amount, log_date, note: "" });
const run = (ws: Workspace, f: (ws: Workspace) => Op[]) => applyOps(ws, f(ws));

describe("progress", () => {
  it("numeric: 5 of 12 books, capped at 100 with the extra shown separately", () => {
    let ws = build(goalOfType("numeric", 12));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("numeric", 5), TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY)).toMatchObject({ percent: 41, over: 0, detail: "5 of 12 books" });
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("numeric", 10), TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY)).toMatchObject({ percent: 100, over: 3 });
  });
  it("never rounds up to 100", () => {
    let ws = build(goalOfType("numeric", 1000));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("numeric", 999.9), TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY).percent).toBe(99);
  });
  it("keeps measurement types separate", () => {
    let ws = build(goalOfType("time", 10));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("time", 90), TODAY));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("numeric", 500), TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY)).toMatchObject({ percent: 15, detail: "1.5 of 10 hours" });
  });
  it("percentage uses the latest reading, and can be read as of a past date", () => {
    let ws = build(goalOfType("percentage"));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("percentage", 60), TODAY));
    ws = run(ws, (w) => act.logProgress(w, w.goals[0], entry("percentage", 20, "2027-05-01"), TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY).percent).toBe(60);
    expect(goalProgress(ws, ws.goals[0], TODAY, "2027-05-02").percent).toBe(20);
  });
  it("milestones and checklist count their own items; empty means no number", () => {
    let ws = build(goalOfType("milestones"));
    expect(goalProgress(ws, ws.goals[0], TODAY).percent).toBeNull();
    ws = applyOps(ws, [...act.createMilestone({ id: "m", title: "M", goal_id: "g" }), ...act.createMilestone({ title: "N", goal_id: "g" }),
      ...act.createTask({ id: "t", title: "T", milestone_id: "m" })]);
    ws = run(ws, (w) => act.setDone(w, "milestone", "m", true, TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY).percent).toBe(50);
    expect(goalProgress(ws, { ...ws.goals[0], progress_type: "checklist" }, TODAY).percent).toBe(0);
    expect(ws.goals[0].status).toBe("in_progress");
  });
  it("habits report consistency, not completion", () => {
    let ws = build(goalOfType("habits"), act.createHabit({ id: "h", name: "H", start_date: "2027-06-12", goal_id: "g" }, DAILY, TODAY));
    ws = run(ws, (w) => act.logHabit(w, w.habits[0], "2027-06-12", { completed: true }, TODAY));
    expect(goalProgress(ws, ws.goals[0], TODAY)).toMatchObject({ percent: 33, word: "consistent" });
  });
});

describe("hierarchy", () => {
  const r = (type: NodeRef["type"], id: string): NodeRef => ({ type, id });
  const ws = build(
    act.createCategory({ id: "c", name: "C" }),
    act.createGoal({ id: "a", title: "A", category_id: "c" }, TODAY),
    act.createGoal({ id: "b", title: "B", parent_goal_id: "a" }, TODAY),
    act.createGoal({ id: "d", title: "D", parent_goal_id: "b" }, TODAY),
    act.createTask({ id: "t", title: "T", goal_id: "d" }),
  );
  it("blocks loops, duplicates, self-links and invalid pairs", () => {
    expect(canParent(ws, r("goal", "a"), r("goal", "d"))).toMatchObject({ ok: false, reason: expect.stringContaining("loop") });
    expect(canParent(ws, r("goal", "b"), r("goal", "a")).ok).toBe(false);
    expect(canParent(ws, r("goal", "a"), r("goal", "a")).ok).toBe(false);
    expect(canParent(ws, r("goal", "a"), r("task", "t")).ok).toBe(false);
    expect(canParent(ws, r("goal", "d"), r("category", "c")).ok).toBe(true);
    const linked = applyOps(ws, act.linkRelated(r("task", "t"), r("goal", "a")));
    expect(canLink(linked, r("goal", "a"), r("task", "t")).ok).toBe(false);
  });
  it("sub-goals inherit their category; detaching is separate and undoable", () => {
    expect(categoryOf(ws, ws.goals.find((g) => g.id === "d"))?.id).toBe("c");
    const ops = act.setParent(r("goal", "b"), null);
    const off = applyOps(ws, ops);
    expect(parentOf("goal", off.goals.find((g) => g.id === "b")!)).toBeNull();
    expect(applyOps(off, invertPatches(ws, ops)).goals).toEqual(ws.goals);
  });
  it("moving a node changes nothing but its position", () => {
    const moved = applyOps(ws, [{ t: "patch", table: "goals", id: "b", patch: { map_x: 900, map_y: 5 } }]);
    expect(treeNodes(moved).map((n) => [n.key, n.parent])).toEqual(treeNodes(ws).map((n) => [n.key, n.parent]));
    expect(resolvePositions(treeNodes(moved)).get("goal:b")).toEqual({ x: 900, y: 5 });
  });
  it("lays out every node without overlap", () => {
    const pos = [...resolvePositions(treeNodes(ws)).values()].map((p) => `${p.x},${p.y}`);
    expect(new Set(pos).size).toBe(6);
  });
});

describe("habit editing", () => {
  it("versions schedule changes and pauses", () => {
    let ws = build(act.createHabit({ id: "h", name: "H", start_date: "2027-06-01" }, DAILY, "2027-06-01"));
    for (const d of range("2027-06-01", "2027-06-14")) ws = run(ws, (w) => act.logHabit(w, w.habits[0], d, { completed: true }, d));
    ws = run(ws, (w) => act.updateHabit(w, w.habits[0], {}, { ...DAILY, frequency: "weekdays", weekdays: [6] }, TODAY));
    expect(ws.habit_schedules).toHaveLength(2);
    expect(habitStats(habitData(ws, ws.habits[0]), TODAY).current).toBe(14);
    ws = run(ws, (w) => act.setHabitStatus(w, w.habits[0], "paused", TODAY));
    ws = run(ws, (w) => act.setHabitStatus(w, w.habits[0], "active", "2027-07-20"));
    expect(ws.habit_pauses[0].end_date).toBe("2027-07-19");
    expect(habitStats(habitData(ws, ws.habits[0]), "2027-07-20").current).toBe(14);
  });
  it("unticking removes the record", () => {
    let ws = build(act.createHabit({ id: "h", name: "H", start_date: TODAY }, DAILY, TODAY));
    ws = run(ws, (w) => act.logHabit(w, w.habits[0], TODAY, { completed: true }, TODAY));
    ws = run(ws, (w) => act.logHabit(w, w.habits[0], TODAY, { completed: false }, TODAY));
    expect(ws.habit_logs).toHaveLength(0);
  });
});

describe("achievements", () => {
  const keys = (ws: Workspace) => newUnlocks(ws, TODAY).map((u) => u.key);
  it("unlock nothing without records", () => {
    expect(keys(emptyWorkspace(profile))).toEqual([]);
    expect(keys(build(act.createCategory({ name: "C" }), goalOfType("milestones")))).toEqual([]);
  });
  it("unlock from evidence, once", () => {
    let ws = build(act.createCategory({ id: "c", name: "C" }), act.createGoal({ id: "g", title: "G", category_id: "c" }, TODAY),
      act.createMilestone({ title: "Shed", kind: "project", goal_id: "g", completed_on: TODAY }));
    expect(keys(ws).sort()).toEqual(["first_blueprint", "first_step", "project_finisher"]);
    ws = applyOps(ws, newUnlocks(ws, TODAY).map((u) => ({ t: "insert", table: "achievement_unlocks", row: { id: u.key, ...u } })));
    expect(keys(ws)).toEqual([]);
  });
  it("consistency needs 21 unbroken days on schedule", () => {
    const make = (days: number) => {
      const start = addDays(TODAY, -days + 1);
      const ws = build(act.createHabit({ id: "h", name: "H", start_date: start }, DAILY, start));
      ws.habit_logs = range(start, TODAY).map((d) => ({ id: d, habit_id: "h", log_date: d, completed: true, value: null, note: "" }));
      return ws;
    };
    expect(keys(make(20))).not.toContain("consistency_builder");
    expect(keys(make(21))).toContain("consistency_builder");
    expect(keys(make(21))).not.toContain("momentum");
    expect(keys(make(35))).toContain("momentum");
  });
  it("future dates and other months don't count early", () => {
    const ws = build(act.createMilestone({ title: "X", completed_on: "2027-12-01" }));
    expect(keys(ws)).toEqual([]);
    expect(ACHIEVEMENTS.find((a) => a.key === "year_in_motion")!.measure(ws, TODAY).value).toBe(0);
  });
});

describe("award thresholds", () => {
  const unlocked = (ws: Workspace, rules: Partial<typeof ACHIEVEMENT_RULES>) => newUnlocks(ws, TODAY, buildAchievements({ ...ACHIEVEMENT_RULES, ...rules })).map((u) => u.key);
  const daily = (dates: string[], start: string) => {
    const ws = build(act.createHabit({ id: "h", name: "H", start_date: start }, DAILY, start));
    ws.habit_logs = dates.map((d) => ({ id: d, habit_id: "h", log_date: d, completed: true, value: null, note: "" }));
    return ws;
  };
  it("keep the wording people already see", () => {
    expect(ACHIEVEMENTS.map((a) => [a.requirement, a.target, a.unit])).toEqual([
      ["Connect a goal to a category on the Year Map.", 1, "connected goal"],
      ["Complete your first milestone.", 1, "milestone"],
      ["Keep one habit on schedule for 21 days without a miss, over at least 3 sessions.", 21, "days on schedule"],
      ["Complete planned work on at least 3 days a week, 4 weeks in a row.", 4, "weeks in a row"],
      ["Complete a project.", 1, "project"],
      ["Record activity on at least 4 days in each of 6 different months.", 6, "active months"],
    ]);
  });
  it("move the rule and the wording together", () => {
    const start = addDays(TODAY, -9);
    const ws = daily(range(start, TODAY), start);
    expect(unlocked(ws, {})).not.toContain("consistency_builder");
    expect(unlocked(ws, { consistency_builder: { days: 10, minSessions: 3 } })).toContain("consistency_builder");
    expect(unlocked(ws, { consistency_builder: { days: 10, minSessions: 11 } })).not.toContain("consistency_builder");
    expect(unlocked(ws, { momentum: { weeks: 1, daysPerWeek: 7 } })).toContain("momentum");
    expect(unlocked(ws, { momentum: { weeks: 2, daysPerWeek: 7 } })).not.toContain("momentum");
    expect(unlocked(ws, { year_in_motion: { months: 1, daysPerMonth: 10 } })).toContain("year_in_motion");
    expect(unlocked(ws, { year_in_motion: { months: 1, daysPerMonth: 11 } })).not.toContain("year_in_motion");
    const a = buildAchievements({ ...ACHIEVEMENT_RULES, first_step: { milestones: 3 }, momentum: { weeks: 1, daysPerWeek: 1 } });
    expect(a[1]).toMatchObject({ requirement: "Complete 3 milestones.", target: 3, unit: "milestones" });
    expect(a[3].requirement).toBe("Complete planned work on at least 1 day a week, 1 week in a row.");
  });
  it("count past the first goal, milestone and project", () => {
    const one = build(act.createCategory({ id: "c", name: "C" }), act.createGoal({ id: "g", title: "G", category_id: "c" }, TODAY),
      act.createMilestone({ title: "Shed", kind: "project", completed_on: TODAY }));
    const rules = { first_blueprint: { goals: 2 }, first_step: { milestones: 2 }, project_finisher: { projects: 2 } };
    expect(unlocked(one, rules)).toEqual([]);
    const two = applyOps(one, [...act.createGoal({ id: "g2", title: "G2", category_id: "c" }, TODAY), ...act.createMilestone({ title: "Desk", kind: "project", completed_on: TODAY })]);
    expect(unlocked(two, rules)).toEqual(["first_blueprint", "first_step", "project_finisher"]);
  });
});

describe("map view", () => {
  it("opens as a list on phones, whatever was chosen on a computer", () => {
    expect(mapView({}, true)).toBe("list");
    expect(mapView({ view: "canvas" }, true)).toBe("list");
    expect(mapView({}, false)).toBe("canvas");
  });
  it("remembers phones and bigger screens separately", () => {
    const s = { view: "list" as const, ...chooseView("canvas", true) };
    expect(mapView(s, true)).toBe("canvas");
    expect(mapView(s, false)).toBe("list");
  });
});

describe("year wall", () => {
  it("has one brick for each day of 2027", () => {
    expect(BRICKS).toHaveLength(365);
    expect(BRICKS[0].date).toBe("2027-01-01");
    expect(BRICKS[364].date).toBe("2027-12-31");
    expect(new Set(BRICKS.map((b) => `${b.x},${b.y}`)).size).toBe(365);
  });
});

describe("write queue", () => {
  const patch = (id: string): Op => ({ t: "patch", table: "goals", id, patch: {} });
  const del = (table: "goals" | "tasks", id: string): Op => ({ t: "delete", table, id });
  it("only sends independent writes together", () => {
    expect(nextBatch([])).toBe(0);
    expect(nextBatch([patch("a"), patch("b"), patch("a")])).toBe(2);
    expect(nextBatch(Array.from({ length: 20 }, (_, i) => patch(String(i))))).toBe(8);
    expect(nextBatch([del("goals", "a"), del("goals", "b"), del("tasks", "c")])).toBe(2);
    expect(nextBatch([...act.createTask({ title: "x" }), ...act.createTask({ title: "y" })])).toBe(1);
  });
});

it("the sample plan is internally consistent", () => {
  const ws = sampleWorkspace(profile, "2026-12-31");
  expect(treeNodes(ws).every((n) => n.parent)).toBe(true);
  expect(ws.habit_logs.every((l) => l.log_date < "2026-12-31")).toBe(true);
  expect(new Set(ws.habit_logs.map((l) => l.habit_id + l.log_date)).size).toBe(ws.habit_logs.length);
});
