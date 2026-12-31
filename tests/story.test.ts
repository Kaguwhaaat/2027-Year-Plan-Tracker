import { describe, expect, it } from "vitest";
import { activityByDay } from "@/lib/achievements";
import { cityPlan } from "@/lib/city";
import { buildReport, periodOf, type SlideKey } from "@/lib/reports";
import { sampleWorkspace } from "@/lib/sample";
import { ENERGY, notesAt, riff, SLIDE_SECONDS, SLIDE_STEPS } from "@/lib/score";
import type { Profile } from "@/lib/types";

const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };

describe("the city", () => {
  it("adds up to the report's own total, for a month and a year", () => {
    const today = "2027-12-20", ws = sampleWorkspace(profile, today), days = activityByDay(ws);
    for (const key of ["2027-11", "2027-12", "2027"]) {
      const p = periodOf(key, today);
      expect(cityPlan(days, p).reduce((s, t) => s + (t.value ?? 0), 0)).toBe(buildReport(ws, p, today).stats.things);
    }
  });
  it("leaves the future unbuilt and an idle day empty", () => {
    const plan = cityPlan(new Map([["2027-06-02", 3]]), periodOf("2027-06", "2027-06-03"));
    expect(plan).toHaveLength(30);
    expect(plan.slice(0, 4).map((t) => t.value)).toEqual([0, 3, 0, null]);
    expect(cityPlan(new Map(), periodOf("2027", "2028-01-01"))).toHaveLength(53);
  });
});

describe("the music", () => {
  it("rises with activity, rests on nothing done and skips what hasn't come", () => {
    expect(riff([1, 5, 10, 0, null])).toEqual([3, 7, 12, null]);
    expect(riff([0, null])).toEqual([0]);
    expect(riff([])).toEqual([0]);
  });
  it("differs between two different months", () => expect(riff([2, 9, 4, 1])).not.toEqual(riff([9, 2, 1, 4])));
  it("starts every slide on a kick, except behind your own words", () => {
    for (const key of Object.keys(ENERGY) as SlideKey[])
      expect(notesAt(0, key, [0]).some((n) => n.voice === "kick")).toBe(key !== "words");
  });
  it("keeps your own words nearly silent", () => {
    const all = Array.from({ length: SLIDE_STEPS }, (_, i) => notesAt(i, "words", [0, 5])).flat();
    expect(all).toHaveLength(4);
  });
  it("gives each slide about seven seconds", () => expect(SLIDE_SECONDS).toBeCloseTo(7.27, 1));
});
