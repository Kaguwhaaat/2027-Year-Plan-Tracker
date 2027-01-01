import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "@/lib/achievements";
import * as act from "@/lib/actions";
import { nextBatch } from "@/lib/data/backend";
import { addDays, range } from "@/lib/dates";
import { applyOps, emptyWorkspace, type Op } from "@/lib/ops";
import { allNewUnlocks, awardRank, badge, PERSONAL_RULES, personalAwards, readUnlock, withinReach } from "@/lib/personal-awards";
import { buildReport, periodOf } from "@/lib/reports";
import { sampleWorkspace } from "@/lib/sample";
import type { HabitLog, ISODate, Profile, Workspace } from "@/lib/types";

const TODAY = "2027-06-16"; // a Wednesday
const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };
const build = (...ops: Op[][]) => applyOps(emptyWorkspace(profile), ops.flat());
const DAILY = { frequency: "daily" as const, weekdays: [], times_per_week: null, interval_days: null };
const keys = (ws: Workspace, today = TODAY) => allNewUnlocks(ws, today).map((u) => u.key);
const find = (ws: Workspace, key: string, today = TODAY) => personalAwards(ws, today).find((a) => a.key === key);
const keep = (ws: Workspace, today = TODAY) => applyOps(ws, allNewUnlocks(ws, today).map((u): Op => ({ t: "insert", table: "achievement_unlocks", row: { id: u.key, ...u } })));
const logs = (dates: ISODate[], habit_id = "h"): HabitLog[] => dates.map((d) => ({ id: habit_id + d, habit_id, log_date: d, completed: true, value: null, note: "" }));
const habit = (start: ISODate, dates: ISODate[], schedule: Parameters<typeof act.createHabit>[1] = DAILY) =>
  ({ ...build(act.createHabit({ id: "h", name: "Run", start_date: start }, schedule, start)), habit_logs: logs(dates) });
const books = (amount: number, date = TODAY) => {
  const ws = build(act.createGoal({ id: "g", title: "Read 12 books", progress_type: "numeric", target_value: 12, unit: "books" }, TODAY));
  return applyOps(ws, act.logProgress(ws, ws.goals[0], { kind: "numeric", amount, log_date: date, note: "" }, TODAY));
};

describe("awards for a goal", () => {
  it("are named after it and arrive at 25, 50 and 75%", () => {
    expect(keys(books(2))).toEqual([]);
    expect(keys(books(3))).toEqual(["goal_25_g"]);
    const half = allNewUnlocks(books(6), TODAY);
    expect(half.map((u) => u.key)).toEqual(["goal_25_g", "goal_50_g"]);
    expect(readUnlock(half[1])).toEqual({ name: "Halfway: Read 12 books", detail: "6 of 12 books" });
    expect(keys(books(12))).not.toContain("goal_done_g"); // finishing is the person's own decision
  });
  it("ignore entries dated in the future", () => expect(keys(books(12, addDays(TODAY, 1)))).toEqual([]));
  it("say when it was finished", () => {
    const ws = build(act.createGoal({ id: "g", title: "Move house", status: "completed", completed_on: "2027-06-01" }, TODAY));
    expect(readUnlock(allNewUnlocks(ws, TODAY).find((u) => u.key === "goal_done_g")!)).toEqual({ name: "Finished: Move house", detail: "Completed 1 Jun 2027" });
  });
  it("skip the marks when one tick would jump several, or when the goal tracks consistency", () => {
    const withParts = (n: number) => build(act.createGoal({ id: "g", title: "G", progress_type: "milestones" }, TODAY), ...range(addDays(TODAY, 1 - n), TODAY).map((d) => act.createMilestone({ title: d, goal_id: "g", completed_on: d })));
    expect(personalAwards(withParts(3), TODAY).filter((a) => a.group === "goal").map((a) => a.key)).toEqual(["goal_done_g"]);
    expect(keys(withParts(4))).toEqual(expect.arrayContaining(["goal_25_g", "goal_50_g", "goal_75_g"]));
    const consistent = build(act.createGoal({ id: "g", title: "G", progress_type: "habits" }, TODAY));
    expect(personalAwards(consistent, TODAY).filter((a) => a.group === "goal").map((a) => a.key)).toEqual(["goal_done_g"]);
  });
});

describe("awards for a habit", () => {
  it("count sessions in a row and in total", () => {
    const from = addDays(TODAY, -9);
    const ws = habit(from, range(from, TODAY));
    expect(keys(ws)).toEqual(expect.arrayContaining(["habit_row_7_h", "habit_total_10_h"]));
    expect(find(ws, "habit_row_30_h")).toMatchObject({ value: 10, target: 30, progress: "Best so far: 10 of 30 in a row" });
    expect(find(ws, "habit_total_10_h")!.evidence).toBe("Reached 16 Jun 2027");
    expect(keys(habit(from, range(addDays(from, 1), TODAY)))).not.toContain("habit_total_10_h");
  });
  it("count weeks for weekly targets, and offer only what the schedule can earn", () => {
    const from = "2027-05-17"; // four whole weeks, then this one
    const ws = habit(from, range(from, "2027-06-13"), { ...DAILY, frequency: "weekly_target", times_per_week: 2 });
    expect(keys(ws)).toContain("habit_weeks_4_h");
    expect(personalAwards(ws, TODAY).some((a) => a.key.startsWith("habit_row"))).toBe(false);
  });
  it("mark a beaten best only when there was a real one to beat", () => {
    const run = (first: number, second: number) => {
      const from = addDays(TODAY, -(first + second));
      return habit(from, [...range(from, addDays(from, first - 1)), ...range(addDays(from, first + 1), TODAY)]);
    };
    expect(keys(run(5, 6))).toContain("habit_best_5_h");
    expect(keys(run(5, 5))).not.toContain("habit_best_5_h");
    expect(keys(run(4, 9)).some((k) => k.startsWith("habit_best"))).toBe(false);
  });
  it("welcome someone back after a week of missed sessions, once they keep it up", () => {
    const back = (away: number, since: number) => {
      const from = addDays(TODAY, -(1 + away + since));
      return habit(from, [from, addDays(from, 1), ...range(addDays(TODAY, 1 - since), TODAY)]);
    };
    expect(keys(back(7, 3))).toContain("habit_back_h");
    expect(find(back(7, 3), "habit_back_h")!.evidence).toMatch(/after 7 days away$/);
    expect(keys(back(6, 3))).not.toContain("habit_back_h");
    expect(find(back(7, 2), "habit_back_h")).toMatchObject({ value: 2, target: 3 });
  });
  it("don't call a planned pause a comeback", () => {
    const from = addDays(TODAY, -14);
    const ws = habit(from, [...range(from, addDays(from, 3)), ...range(addDays(TODAY, -2), TODAY)]);
    ws.habit_pauses = [{ id: "p", habit_id: "h", start_date: addDays(from, 4), end_date: addDays(TODAY, -3) }];
    expect(find(ws, "habit_back_h")).toBeUndefined();
  });
});

describe("awards for plans and numbers", () => {
  const tasks = (n: number, due: ISODate | null) => build(...Array.from({ length: n }, (_, i) => act.createTask({ title: `T${i}`, due_date: due, completed_on: "2027-06-10" })));
  it("count deadlines only when the date was met", () => {
    expect(keys(tasks(5, "2027-06-10"))).toContain("plan_ontime_5");
    expect(keys(tasks(5, "2027-06-09"))).not.toContain("plan_ontime_5");
    expect(keys(tasks(5, null))).not.toContain("plan_ontime_5");
    expect(keys(tasks(10, null))).toContain("plan_tasks_10");
  });
  it("add up logged hours without rounding up early", () => {
    const hours = (minutes: number) => {
      const ws = build(act.createGoal({ id: "g", title: "G", progress_type: "time", target_value: 1000 }, TODAY));
      return applyOps(ws, act.logProgress(ws, ws.goals[0], { kind: "time", amount: minutes, log_date: TODAY, note: "" }, TODAY));
    };
    expect(keys(hours(599))).not.toContain("numbers_hours_10");
    expect(keys(hours(600))).toContain("numbers_hours_10");
  });
  it("name a record week once it is over, after enough weeks to compare", () => {
    const weekly = (counts: number[], last: ISODate) => build(...counts.flatMap((n, i) => Array.from({ length: n }, (_, j) => act.createTask({ title: `${i}-${j}`, completed_on: addDays(last, -7 * (counts.length - 1 - i)) }))));
    expect(keys(weekly([2, 2, 2, 2, 3], "2027-06-07"))).toContain("numbers_week_202706");
    expect(readUnlock(allNewUnlocks(weekly([2, 2, 2, 2, 3], "2027-06-07"), TODAY).find((u) => u.key === "numbers_week_202706")!)).toEqual({ name: "Record week: June 2027", detail: "3 things done in the week of 7 Jun 2027, up from 2" });
    expect(keys(weekly([2, 2, 2, 3], "2027-06-07"))).not.toContain("numbers_week_202706"); // too few weeks before it
    expect(keys(weekly([2, 2, 2, 2, 2], "2027-06-07"))).not.toContain("numbers_week_202706"); // a tie
    expect(keys(weekly([2, 2, 2, 2, 3], "2027-06-14"))).not.toContain("numbers_week_202706"); // this week isn't over
  });
  it("need every category in the same month, and at least three", () => {
    const plan = (n: number, dates: ISODate[]) => build(...Array.from({ length: n }, (_, i) => [
      ...act.createCategory({ id: `c${i}`, name: `C${i}` }), ...act.createGoal({ id: `g${i}`, title: `G${i}`, category_id: `c${i}` }, TODAY),
      ...(dates[i] ? act.createTask({ title: "T", goal_id: `g${i}`, completed_on: dates[i] }) : []),
    ]));
    expect(keys(plan(3, ["2027-06-01", "2027-06-02", "2027-06-03"]))).toContain("numbers_balance");
    expect(keys(plan(3, ["2027-06-01", "2027-06-02", "2027-05-31"]))).not.toContain("numbers_balance");
    expect(keys(plan(4, ["2027-06-01", "2027-06-02", "2027-06-03"]))).not.toContain("numbers_balance");
    expect(keys(plan(2, ["2027-06-01", "2027-06-02"]))).not.toContain("numbers_balance");
  });
});

describe("earned awards", () => {
  it("come from records only, and only once", () => {
    expect(keys(emptyWorkspace(profile))).toEqual([]);
    expect(keys(keep(books(6)))).toEqual([]);
  });
  it("stay, with their name, when the goal slips back, is renamed or is deleted", () => {
    const ws = keep(books(6));
    const gone = { ...ws, goals: [], progress_logs: [] };
    expect(gone.achievement_unlocks.map((u) => readUnlock(u).name)).toEqual(["A quarter built: Read 12 books", "Halfway: Read 12 books"]);
    expect(buildReport(gone, periodOf("2027-06", TODAY)!, TODAY).awards.map((a) => a.name)).toContain("Halfway: Read 12 books");
  });
  it("always fit what the database accepts", () => {
    const title = "📚".repeat(600);
    const long = build(act.createGoal({ id: act.uid(), title, status: "completed", completed_on: TODAY }, TODAY));
    for (const ws of [sampleWorkspace(profile, TODAY), long])
      for (const u of allNewUnlocks(ws, TODAY)) {
        expect(u.key).toMatch(/^[a-z0-9_]{1,60}$/);
        expect([...u.evidence].length).toBeLessThanOrEqual(1000);
        expect(u.evidence.isWellFormed()).toBe(true);
      }
    const biggest = personalAwards(sampleWorkspace(profile, TODAY), TODAY).map((a) => a.key);
    expect(Math.max(...biggest.map((k) => k.length))).toBeLessThanOrEqual(60);
    expect(new Set(biggest).size).toBe(biggest.length);
  });
  it("follow the numbers in PERSONAL_RULES", () => {
    const rules = { ...PERSONAL_RULES, goal: { marks: [10], minParts: 1 } };
    expect(personalAwards(books(2), TODAY, rules).filter((a) => a.group === "goal")[0]).toMatchObject({ key: "goal_10_g", name: "10% built: Read 12 books", value: 16 });
  });
  it("are saved eight at a time, apart from other changes", () => {
    const award = { t: "insert", table: "achievement_unlocks", row: {} } as unknown as Op;
    const other = { t: "insert", table: "tasks", row: {} } as unknown as Op;
    expect([nextBatch([award]), nextBatch([award, award, other]), nextBatch(Array(20).fill(award)), nextBatch([other, award])]).toEqual([1, 2, 8, 1]);
  });
});

describe("the awards page", () => {
  it("puts the closest unearned award first, one for each goal or habit", () => {
    const ws = keep(books(5));
    const near = withinReach(personalAwards(ws, TODAY), new Set(ws.achievement_unlocks.map((u) => u.key)), 3);
    expect(near[0]).toMatchObject({ key: "goal_50_g", progress: "41% of 50%" });
    expect(new Set(near.map((a) => a.card)).size).toBe(near.length);
  });
  it("has a badge for every award, and ranks certificates first", () => {
    expect([badge("goal_50_abc"), badge("goal_done_abc"), badge("habit_best_5_h"), badge("numbers_week_202706"), badge("plan_tasks_250")].map((b) => b.label)).toEqual(["50%", "", "", "", "250"]);
    expect(["plan_tasks_10", "goal_done_x", ACHIEVEMENTS[0].key, "goal_25_x"].sort((a, b) => awardRank(a) - awardRank(b))).toEqual([ACHIEVEMENTS[0].key, "goal_done_x", "goal_25_x", "plan_tasks_10"]);
  });
});
