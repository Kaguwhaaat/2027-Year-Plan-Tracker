import { describe, expect, it } from "vitest";
import { behind, goalPoints, goalRecords, recordsIn, sessionsBehind, streakAt, type Measure } from "@/lib/behind";
import { addDays, daysBetween } from "@/lib/dates";
import * as n from "@/lib/numbers";
import { clusters, CLOSEST, moveTo, named, panView, scale, strip, viewTicks, zoomView } from "@/lib/plot";
import { sampleWorkspace } from "@/lib/sample";
import type { Profile } from "@/lib/types";

const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };

describe("what is behind a figure", () => {
  for (const today of ["2026-12-31", "2027-03-10", "2027-10-31"]) {
    const ws = sampleWorkspace(profile, today), units = n.unitMap(ws, today), from = addDays(today, -100);
    it(`adds up to it, for every measure and week (${today})`, () => {
      let seen = 0;
      for (const w of n.weeklyNumbers(ws, units, from, today, today)) {
        const s = n.periodStats(ws, units, w.from, w.to, today);
        const list = (m: Measure) => { const b = behind(ws, units, m, w.from, w.to, today); return "records" in b ? b.records : []; };
        for (const m of ["things", "sessions", "tasks", "milestones", "goals"] as const) expect([w.from, m, list(m).length]).toEqual([w.from, m, s[m]]);
        expect(new Set(list("activeDays").map((r) => r.date)).size).toBe(s.activeDays);
        expect(Number((ws.progress_logs.filter((l) => list("hours").some((r) => r.id === l.id)).reduce((a, l) => a + l.amount, 0) / 60).toFixed(1))).toBeCloseTo(s.hours, 1);
        const j = sessionsBehind(ws, units, w.from, w.to, today), due = j.reduce((a, x) => a + x.due, 0);
        expect(due ? Math.round((j.reduce((a, x) => a + x.done, 0) / due) * 100) : null).toBe(s.consistency);
        seen += s.things;
      }
      expect(seen).toBeGreaterThan(0);
    });
    it(`a goal's line is explained by its own records, each used once (${today})`, () => {
      for (const g of ws.goals) {
        const points = goalPoints(ws, g, units, from, today, today);
        const each = points.flatMap((p) => goalRecords(ws, g, p.since, p.date).map((r) => r.id));
        expect(new Set(each).size).toBe(each.length);
        if (points.length) expect(each.length).toBe(goalRecords(ws, g, "0001-01-01", today).length);
        // A goal measured by milestones, tasks or entries can't move without one.
        points.forEach((p, i) => { if (i && g.progress_type !== "habits" && p.value !== points[i - 1].value) expect(goalRecords(ws, g, p.since, p.date).length).toBeGreaterThan(0); });
      }
    });
  }
  it("is narrowed by the same filters", () => {
    const today = "2027-03-10", ws = sampleWorkspace(profile, today), goal = ws.goals.find((g) => ws.habits.some((h) => h.goal_id === g.id))!;
    const part = n.scopeTo(ws, { goal: goal.id });
    expect(recordsIn(part, addDays(today, -60), today).every((r) => r.goal && part.goals.some((g) => g.id === r.goal!.id))).toBe(true);
  });
  it("knows where a day sits in its streak", () => {
    const u = (d: string, state: "done" | "missed") => ({ kind: "day" as const, start: d, end: d, state, achieved: 1, expected: 1 });
    const units = [u("2027-01-01", "done"), u("2027-01-02", "missed"), u("2027-01-04", "done"), u("2027-01-06", "done"), u("2027-01-08", "done")];
    expect(streakAt(units, "2027-01-06")).toMatchObject({ nth: 2, length: 3, start: "2027-01-04", end: "2027-01-08" });
    expect(streakAt(units, "2027-01-01")).toMatchObject({ nth: 1, length: 1 });
    expect(streakAt(units, "2027-01-02")).toBeNull();
    expect(streakAt(units, "2027-01-05")).toBeNull();
  });
});

describe("charts", () => {
  it("use round steps that always fit the tallest mark", () => {
    for (let m = 0; m < 3000; m += 7.3) { const s = scale(m); expect(s.top).toBeGreaterThanOrEqual(m); expect(s.ticks.length).toBeLessThanOrEqual(5); }
    expect(scale(26)).toEqual({ top: 30, ticks: [0, 10, 20, 30] });
    expect(scale(100).ticks).toEqual([0, 50, 100]);
    expect(scale(0)).toEqual({ top: 1, ticks: [0, 1] });
  });
  it("name the newest mark and never too many", () => {
    for (const k of [1, 7, 12, 27, 53]) { expect(named(k).at(-1)).toBe(k - 1); expect(named(k).length).toBeLessThanOrEqual(6); }
  });
  it("move by key and stop at the ends", () => {
    expect([moveTo("ArrowRight", 3, 5), moveTo("ArrowRight", 4, 5), moveTo("ArrowLeft", 0, 5), moveTo("End", 0, 5), moveTo("ArrowDown", 2, 30, 7), moveTo("a", 2, 5)]).toEqual([4, 4, 0, 4, 9, null]);
  });
});

describe("the milestone timeline's window", () => {
  const s = strip(["2027-01-10", "2027-11-20"], "2027-06-01");
  it("has room at both ends", () => { expect(s).toEqual({ start: "2026-12-27", total: daysBetween("2026-12-27", "2027-11-20") + 14 }); });
  it("zooms around the day under the pointer and never leaves the strip", () => {
    const v = { from: 100, days: 100 }, z = zoomView(v, 0.5, 0.25, s.total);
    expect(z.from + 0.25 * z.days).toBeCloseTo(125);
    let w = v;
    for (let i = 0; i < 20; i++) w = zoomView(w, 0.5, 0.9, s.total);
    expect(w.days).toBe(CLOSEST);
    for (let i = 0; i < 20; i++) w = zoomView(w, 2, 0.1, s.total);
    expect(w).toEqual({ from: 0, days: s.total });
    expect(panView(v, 9999, s.total).from).toBe(s.total - 100);
    expect(panView(v, -9999, s.total).from).toBe(0);
  });
  it("names weeks close in and months further out", () => {
    expect(viewTicks(s.start, { from: 0, days: 28 }, 8).map((t) => t.label)).toEqual(["28 Dec", "4 Jan", "11 Jan", "18 Jan"]);
    for (const most of [4, 8, 12]) { const t = viewTicks(s.start, { from: 0, days: s.total }, most); expect(t.length).toBeLessThanOrEqual(most + 1); expect(t.every((x) => x.date.endsWith("-01"))).toBe(true); }
  });
  it("gathers marks that would touch and loses none", () => {
    const c = clusters([5, 90, 8, 60, 30].map((at) => ({ at })), 20);
    expect(c.map((g) => g.map((x) => x.at))).toEqual([[5, 8], [30], [60], [90]]);
  });
});
