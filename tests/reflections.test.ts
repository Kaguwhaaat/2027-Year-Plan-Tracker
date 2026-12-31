import { describe, expect, it } from "vitest";
import * as act from "@/lib/actions";
import { applyOps, emptyWorkspace } from "@/lib/ops";
import { byMonth, findReflections, NO_REFLECTION_FILTERS, PROMPTS, reflectionChoices, tidyReflectionFilters, type ReflectionFilters } from "@/lib/reflections";
import type { Note, Profile } from "@/lib/types";
import { reflectionSchema } from "@/lib/validation";

const profile: Profile = { id: "u", display_name: "", timezone: "UTC", week_starts_on: 1, priorities: [], default_progress_type: "milestones", onboarded_at: null, map_settings: {} };
const note = (id: string, note_date: string, body: string, prompt = "", goal_id: string | null = null, hour = "12"): Note => ({ id, note_date, body, prompt, goal_id, created_at: `${note_date}T${hour}:00:00Z` });
const ws = applyOps(emptyWorkspace(profile), act.createGoal({ id: "g", title: "Learn café French" }, "2027-01-01"));
ws.notes = [
  note("a", "2027-01-05", "Slept badly but ran anyway", PROMPTS[2]),
  note("b", "2027-02-10", "Ordered lunch in French", PROMPTS[0], "g", "09"),
  note("c", "2027-02-10", "A plain thought", "", null, "18"),
  note("d", "2027-02-01", "An older question", "Retired question?", "g"),
];
const find = (f: Partial<ReflectionFilters>) => findReflections(ws, { ...NO_REFLECTION_FILTERS, ...f }).map((n) => n.id);

describe("finding reflections", () => {
  it("lists newest first, by date and then by when it was written", () => expect(find({})).toEqual(["c", "b", "d", "a"]));
  it("searches the entry, its question and its goal, ignoring case and accents", () => {
    expect(find({ search: "RAN slept" })).toEqual(["a"]);
    expect(find({ search: "challenged" })).toEqual(["a"]);
    expect(find({ search: "cafe" })).toEqual(["b", "d"]);
    expect(find({ search: "slept lunch" })).toEqual([]);
  });
  it("filters by question, goal and month, together", () => {
    expect(find({ prompt: "blank" })).toEqual(["c"]);
    expect(find({ prompt: PROMPTS[0] })).toEqual(["b"]);
    expect(find({ goal: "none" })).toEqual(["c", "a"]);
    expect(find({ goal: "g", month: "2027-02", search: "lunch" })).toEqual(["b"]);
  });
  it("offers only choices that have entries, and keeps questions no longer asked", () => {
    const c = reflectionChoices(ws.notes);
    expect(c.prompts).toEqual([PROMPTS[0], PROMPTS[2], "Retired question?"]);
    expect(c.months).toEqual(["2027-02", "2027-01"]);
  });
  it("forgets a filter once its last entry is gone", () => {
    const f = { search: "x", prompt: PROMPTS[2], goal: "g", month: "2027-01" };
    expect(tidyReflectionFilters(ws.notes, f)).toEqual(f);
    expect(tidyReflectionFilters(ws.notes.filter((n) => n.id === "c"), f)).toEqual({ search: "x", prompt: "", goal: "", month: "" });
  });
  it("groups by month without losing any", () => {
    const g = byMonth(findReflections(ws, NO_REFLECTION_FILTERS));
    expect(g.map((x) => [x.month, x.notes.length])).toEqual([["2027-02-01", 3], ["2027-01-01", 1]]);
  });
});

describe("writing a reflection", () => {
  const parse = (v: object) => reflectionSchema("2027-02-10").safeParse({ prompt: "", goal_id: "", note_date: "2027-02-10", body: " Hi ", ...v });
  it("needs only some text", () => expect(parse({}).data).toEqual({ prompt: "", goal_id: null, note_date: "2027-02-10", body: "Hi" }));
  it("turns away empty text, text over the limit, and days that haven't happened", () => {
    expect(parse({ body: "  \n " }).success).toBe(false);
    expect(parse({ body: "x".repeat(5001) }).success).toBe(false);
    expect(parse({ note_date: "2027-02-11" }).success).toBe(false);
    expect(parse({ note_date: "" }).success).toBe(false);
  });
});

it("deleting a goal warns about its reflections and leaves the others", () => {
  expect(act.deletionImpact(ws, { type: "goal", id: "g" })).toContain("2 notes and reflections");
  expect(applyOps(ws, act.deleteEntity({ type: "goal", id: "g" })).notes.map((n) => n.id)).toEqual(["a", "c"]);
});
