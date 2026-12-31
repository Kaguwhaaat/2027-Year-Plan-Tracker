import { describe, expect, it } from "vitest";
import { addDays, range, todayIn, weekday } from "@/lib/dates";
import { buildRuns, buildUnits, habitStats, isScheduled, type HabitData } from "@/lib/habits";
import type { Habit, HabitLog, HabitPause, HabitSchedule } from "@/lib/types";

const habit = (p: Partial<Habit> = {}): Habit => ({
  id: "h", goal_id: null, milestone_id: null, name: "Run", description: "", color: null, status: "active", tracking_method: "check",
  target_value: null, unit: "", start_date: "2027-03-01", end_date: null, reminder_time: null, created_at: "",
  map_x: null, map_y: null, map_collapsed: false, map_linked: true, ...p,
});
const sched = (p: Partial<HabitSchedule>): HabitSchedule => ({
  id: "s1", habit_id: "h", effective_from: "2027-03-01", frequency: "daily", weekdays: [], times_per_week: null, interval_days: null, ...p,
});
const data = (schedules: HabitSchedule[], done: string[], pauses: HabitPause[] = [], h = habit()): HabitData => ({
  habit: h, schedules, pauses,
  logs: new Map(done.map((d) => [d, { id: d, habit_id: "h", log_date: d, completed: true, value: null, note: "" } as HabitLog])),
});
// 1 March 2027 is a Monday.
const MWF = sched({ frequency: "weekdays", weekdays: [1, 3, 5] });

describe("dates", () => {
  it("uses the configured timezone, not the device's", () => {
    const t = new Date("2027-01-01T02:00:00Z");
    expect(todayIn("UTC", t)).toBe("2027-01-01");
    expect(todayIn("America/New_York", t)).toBe("2026-12-31");
    expect(todayIn("Asia/Manila", new Date("2026-12-31T16:30:00Z"))).toBe("2027-01-01");
    expect(todayIn("Not/AZone", t)).toBe("2027-01-01");
  });
  it("steps across daylight-saving changes one day at a time", () => {
    const days = range("2027-03-01", "2027-11-30");
    expect(new Set(days).size).toBe(275);
    expect(days.every((d, i) => i === 0 || weekday(d) === (weekday(days[i - 1]) + 1) % 7)).toBe(true);
  });
});

describe("Monday / Wednesday / Friday", () => {
  it("ignores unscheduled days", () => {
    const s = habitStats(data([MWF], ["2027-03-01", "2027-03-03", "2027-03-05", "2027-03-08"]), "2027-03-09");
    expect(s.current).toBe(4);
    expect(s.overall).toBe(100);
  });
  it("breaks on a missed scheduled day and keeps the old streak on record", () => {
    const s = habitStats(data([MWF], ["2027-03-01", "2027-03-03", "2027-03-05", "2027-03-10"]), "2027-03-11");
    expect(s.current).toBe(1);
    expect(s.longest).toBe(3);
    expect(s.runs.map((r) => r.length)).toEqual([1, 3]);
    expect(s.overall).toBe(80);
  });
  it("leaves today open until it is over", () => {
    const d = data([MWF], ["2027-03-01", "2027-03-03"]);
    expect(habitStats(d, "2027-03-05").current).toBe(2);
    expect(habitStats(d, "2027-03-06").current).toBe(0);
  });
  it("counts an extra session in the total only", () => {
    const s = habitStats(data([MWF], ["2027-03-01", "2027-03-02"]), "2027-03-02");
    expect([s.current, s.total]).toEqual([1, 2]);
  });
});

describe("weekly targets", () => {
  const W3 = sched({ frequency: "weekly_target", times_per_week: 3 });
  it("judges whole weeks and leaves the open week pending", () => {
    const s = habitStats(data([W3], ["2027-03-02", "2027-03-04", "2027-03-07", "2027-03-08"]), "2027-03-10");
    expect(s.kind).toBe("week");
    expect(s.current).toBe(1);
    expect(s.units.map((u) => u.state)).toEqual(["done", "pending"]);
  });
  it("marks a short week missed, with partial credit in consistency", () => {
    const s = habitStats(data([W3], ["2027-03-02", "2027-03-04"]), "2027-03-08");
    expect(s.current).toBe(0);
    expect(s.overall).toBe(67);
  });
  it("excuses a week cut short by a mid-week start", () => {
    const h = habit({ start_date: "2027-03-05" });
    const s = habitStats(data([{ ...W3, effective_from: "2027-03-05" }], ["2027-03-05"], [], h), "2027-03-09");
    expect(s.units[0].state).toBe("excused");
    expect(s.overall).toBeNull();
  });
});

describe("intervals, pauses, edits and end dates", () => {
  it("supports every N days", () => {
    const d = data([sched({ frequency: "interval", interval_days: 3 })], ["2027-03-01", "2027-03-04", "2027-03-07"]);
    expect(isScheduled(d, "2027-03-04")).toBe(true);
    expect(isScheduled(d, "2027-03-05")).toBe(false);
    expect(habitStats(d, "2027-03-09").current).toBe(3);
  });
  it("carries a streak across a pause", () => {
    const d = data([sched({})], ["2027-03-01", "2027-03-02", "2027-03-08", "2027-03-09"],
      [{ id: "p", habit_id: "h", start_date: "2027-03-03", end_date: "2027-03-07" }]);
    expect(habitStats(d, "2027-03-09").current).toBe(4);
  });
  it("judges each day by the schedule in force that day", () => {
    const d = data([MWF, sched({ id: "s2", effective_from: "2027-03-08" })],
      ["2027-03-01", "2027-03-03", "2027-03-05", "2027-03-08", "2027-03-09"]);
    expect(habitStats(d, "2027-03-09").current).toBe(5);
  });
  it("starts a new run when switching to weekly targets, keeping the old one", () => {
    const d = data([sched({}), sched({ id: "s2", effective_from: "2027-03-08", frequency: "weekly_target", times_per_week: 1 })],
      [...range("2027-03-01", "2027-03-07"), "2027-03-09"]);
    const { runs } = buildRuns(buildUnits(d, "2027-03-15"));
    expect(runs.map((r) => [r.kind, r.length])).toEqual([["day", 7], ["week", 1]]);
  });
  it("stops judging after the end date", () => {
    const h = habit({ end_date: "2027-03-03" });
    expect(habitStats(data([sched({})], range("2027-03-01", "2027-03-03"), [], h), "2027-06-01").current).toBe(3);
  });
  it("has nothing to judge before the start", () => {
    expect(habitStats(data([sched({})], []), "2027-02-20").overall).toBeNull();
  });
  it("handles a full year quickly", () => {
    const d = data([sched({})], range("2027-03-01", addDays("2027-03-01", 364)));
    const t = performance.now();
    expect(habitStats(d, addDays("2027-03-01", 364)).longest).toBe(365);
    expect(performance.now() - t).toBeLessThan(500);
  });
});
