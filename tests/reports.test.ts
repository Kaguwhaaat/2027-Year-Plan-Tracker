import { describe, expect, it } from "vitest";
import * as act from "@/lib/actions";
import { range } from "@/lib/dates";
import { applyOps, emptyWorkspace, type Op } from "@/lib/ops";
import { goalProgress } from "@/lib/progress";
import { buildReport, defaultYear, periodOf, readPeriod, reportNotes, storyGuess, storySlides, verdict } from "@/lib/reports";
import { sampleWorkspace } from "@/lib/sample";
import type { HabitLog, Profile, Workspace } from "@/lib/types";

const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };
const make = (...ops: Op[][]) => applyOps(emptyWorkspace(profile), ops.flat());
const ticks = (habit_id: string, days: string[]): HabitLog[] => days.map((d) => ({ id: habit_id + d, habit_id, log_date: d, completed: true, value: null, note: "" }));
const DAILY = { frequency: "daily" as const, weekdays: [], times_per_week: null, interval_days: null };
const report = (ws: Workspace, key: string, today: string) => buildReport(ws, periodOf(key, today), today);

describe("period", () => {
  it("says so far until the last day is over", () => {
    expect(periodOf("2027-06", "2027-06-30")).toMatchObject({ from: "2027-06-01", to: "2027-06-30", state: "so far", label: "June 2027" });
    expect(periodOf("2027-06", "2027-07-01").state).toBe("complete");
    expect(periodOf("2027", "2027-03-05")).toMatchObject({ kind: "year", to: "2027-03-05", end: "2027-12-31", state: "so far" });
    expect(periodOf("2027", "2026-12-31").state).toBe("future");
  });
  it("reads the address safely", () => {
    expect(["2027", "2027-02", "2027-13", "x", null].map((s) => readPeriod(s, "2027-05-05"))).toEqual(["2027", "2027-02", "2027-05", "2027-05", "2027-05"]);
  });
  it("opens the plan's year before it has records", () => expect(defaultYear(make(), "2026-12-31")).toBe("2027"));
});

describe("streaks", () => {
  const ws = make(act.createHabit({ id: "h", name: "H", start_date: "2027-05-01" }, DAILY, "2027-05-01"));
  ws.habit_logs = ticks("h", [...range("2027-05-20", "2027-06-04"), ...range("2027-06-10", "2027-06-12")]);
  it("count only sessions inside the period", () => {
    expect(report(ws, "2027-06", "2027-08-01").streaks.map((s) => s.streak)).toEqual([4]);
    expect(report(ws, "2027", "2027-08-01").streaks.map((s) => s.streak)).toEqual([16]);
  });
  it("one session is not a streak", () => {
    const one = { ...ws, habit_logs: ticks("h", ["2027-06-02"]) };
    expect(report(one, "2027-06", "2027-08-01").streaks).toEqual([]);
  });
  it("runs of days and of weeks are kept apart", () => {
    const both = applyOps(ws, act.createHabit({ id: "w", name: "W", start_date: "2027-05-03" }, { ...DAILY, frequency: "weekly_target", times_per_week: 1 }, "2027-05-03"));
    both.habit_logs = [...ws.habit_logs, ...ticks("w", ["2027-05-04", "2027-05-11", "2027-05-18"])];
    expect(report(both, "2027-05", "2027-08-01").streaks.map((s) => [s.kind, s.streak])).toEqual([["day", 12], ["week", 3]]);
  });
});

describe("figures", () => {
  it("date goals by the user's own day, not the server's", () => {
    const ws = make(act.createGoal({ id: "g", title: "G", created_at: "2027-05-31T20:00:00Z" }, "2027-05-31"));
    ws.profile = { ...ws.profile, timezone: "Asia/Manila" };
    expect(report(ws, "2027-06", "2027-06-05").goalsAdded).toHaveLength(1);
    expect(report(ws, "2027-05", "2027-06-05").goalsAdded).toHaveLength(0);
  });
  it("agree with each other and with the goals themselves", () => {
    const today = "2027-12-20", ws = sampleWorkspace(profile, today), r = report(ws, "2027", today);
    const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);
    expect(sum(r.activity.map((a) => a.value))).toBe(r.stats.things);
    expect(sum(r.weekdays.map((a) => a.value))).toBe(r.stats.things);
    expect(sum(r.categories.map((c) => c.stats.things))).toBe(r.stats.things);
    expect(sum(r.habits.map((h) => h.sessions))).toBe(r.stats.sessions);
    expect(r.milestones).toHaveLength(r.stats.milestones);
    for (const m of r.moved) expect(m.after).toBe(goalProgress(ws, m.goal, today).percent);
    const month = report(ws, "2027-11", today);
    expect(sum(month.activity.map((a) => a.value))).toBe(month.stats.things);
  });
  it("months still to come are blank, not zero", () => {
    expect(report(make(), "2027", "2027-03-05").activity.map((a) => a.value)).toEqual([0, 0, 0, ...Array(9).fill(null)]);
  });
  it("a tie for busiest day is reported as a tie, and single things have no busiest day", () => {
    const t = (id: string, d: string) => act.createTask({ id, title: id, completed_on: d });
    expect(report(make(t("a", "2027-06-02"), t("b", "2027-06-02"), t("c", "2027-06-09"), t("d", "2027-06-09")), "2027-06", "2027-07-01").busiest).toEqual({ date: "2027-06-02", count: 2, ties: 2 });
    expect(report(make(t("a", "2027-06-02")), "2027-06", "2027-07-01").busiest).toBeNull();
  });
});

describe("story", () => {
  it("has no slide without something to show", () => {
    expect(storySlides(report(make(), "2027-06", "2027-06-05"), 0)).toEqual(["cover", "summary"]);
    expect(report(make(), "2027-06", "2027-06-05").empty).toBe(true);
    const r = report(make(act.createTask({ id: "a", title: "A", completed_on: "2027-06-02" })), "2027-06", "2027-06-05");
    expect(storySlides(r, 0)).toEqual(["cover", "things", "summary"]);
    expect(storySlides(r, 1)).toContain("words");
  });
});

it("offers the period's reflections and monthly reviews, oldest first", () => {
  const ws = make();
  const note = (id: string, d: string) => ({ id, goal_id: null, note_date: d, prompt: "", body: id, created_at: `${d}T12:00:00Z` });
  ws.notes = [note("late", "2027-06-20"), note("early", "2027-06-02"), note("other", "2027-07-01")];
  ws.reflections = [{ id: "r", month: "2027-06", built: "A shed", learned: "", next: "Paint" }, { id: "blank", month: "2027-05", built: "", learned: "", next: "" }];
  expect(reportNotes(ws, periodOf("2027-06", "2027-07-05")).map((n) => [n.id, n.body])).toEqual([["r", "Built: A shed\n\nNext: Paint"], ["early", "early"], ["late", "late"]]);
  expect(reportNotes(ws, periodOf("2027", "2027-07-05")).map((n) => n.id)).toEqual(["r", "early", "late", "other"]);
});

describe("story guesses", () => {
  const today = "2027-12-20";
  const r = buildReport(sampleWorkspace(profile, today), periodOf("2027", today), today);
  it("offer real choices, with the right answer among them", () => {
    for (const key of ["habits", "activity", "categories"] as const) {
      const g = storyGuess(r, key)!;
      expect(g.options.length).toBeGreaterThan(1);
      expect(g.options.length).toBeLessThanOrEqual(4);
      expect(g.options.map((o) => o.id)).toContain(g.answer);
      expect(new Set(g.options.map((o) => o.id)).size).toBe(g.options.length);
    }
    const top = [...r.habits].sort((a, b) => b.sessions - a.sessions)[0];
    expect(storyGuess(r, "habits")!.answer).toBe(top.habit.id);
    expect(storyGuess(r, "activity")!.options.every((o) => r.activity[Number(o.id)].value)).toBe(true);
  });
  it("aren't asked when there is one choice, a tie, or nothing to guess", () => {
    expect(storyGuess({ ...r, habits: r.habits.slice(0, 1) }, "habits")).toBeNull();
    expect(storyGuess({ ...r, activity: [{ label: "a", value: 4 }, { label: "b", value: 4 }, { label: "c", value: 1 }] }, "activity")).toBeNull();
    expect(storyGuess({ ...r, activity: [{ label: "a", value: 4 }, { label: "b", value: 0 }, { label: "c", value: null }] }, "activity")).toBeNull();
    expect(storyGuess(r, "cover")).toBeNull();
  });
  it("say whether it was right, and nothing to someone who asked to be shown", () => {
    const g = { question: "?", options: [{ id: "a", label: "Run" }, { id: "b", label: "Read" }], answer: "a" };
    expect(verdict(g, "a")).toBe("You guessed it.");
    expect(verdict(g, "b")).toBe('Not quite. You said "Read", but it was "Run".');
    expect(verdict(g, "")).toBeNull();
  });
});
