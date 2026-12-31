import type { ISODate, Note, Workspace } from "./types";

/** All optional. An entry stores the question it answered, so rewording one here never changes past entries. */
export const PROMPTS = [
  "What went well this week?",
  "What did I learn?",
  "What challenged me?",
  "What should I focus on next?",
  "What am I proud of accomplishing?",
];

export interface ReflectionFilters {
  search: string;
  prompt: string; // a question, "blank" for notes without one, or "" for all
  goal: string; // an id, "none" for entries without a goal, or "" for all
  month: string; // yyyy-MM, or "" for all
}
export const NO_REFLECTION_FILTERS: ReflectionFilters = { search: "", prompt: "", goal: "", month: "" };

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const newestFirst = (a: Note, b: Note) => b.note_date.localeCompare(a.note_date) || b.created_at.localeCompare(a.created_at);

/** Every word searched for must appear somewhere in the entry, its question or its goal. */
export function findReflections(ws: Workspace, f: ReflectionFilters): Note[] {
  const words = plain(f.search).split(/\s+/).filter(Boolean);
  const titles = new Map(ws.goals.map((g) => [g.id, g.title]));
  return ws.notes.filter((n) => {
    if (f.prompt && (f.prompt === "blank" ? n.prompt !== "" : n.prompt !== f.prompt)) return false;
    if (f.goal && (n.goal_id ?? "none") !== f.goal) return false;
    if (f.month && !n.note_date.startsWith(f.month)) return false;
    if (!words.length) return true;
    const text = plain(`${n.body} ${n.prompt} ${titles.get(n.goal_id ?? "") ?? ""}`);
    return words.every((w) => text.includes(w));
  }).sort(newestFirst);
}

/** Only choices that have entries, so a filter never leads to a dead end by itself. */
export function reflectionChoices(notes: Note[]) {
  const asked = new Set(notes.map((n) => n.prompt));
  return {
    prompts: [...PROMPTS.filter((p) => asked.has(p)), ...[...asked].filter((p) => p && !PROMPTS.includes(p)).sort()],
    blank: asked.has(""),
    goals: new Set(notes.map((n) => n.goal_id)),
    months: [...new Set(notes.map((n) => n.note_date.slice(0, 7)))].sort().reverse(),
  };
}
/** Forgets a choice once its last entry is gone, so the list is never empty for a hidden reason. */
export function tidyReflectionFilters(notes: Note[], f: ReflectionFilters): ReflectionFilters {
  const c = reflectionChoices(notes);
  return {
    ...f,
    prompt: (f.prompt === "blank" ? c.blank : c.prompts.includes(f.prompt)) ? f.prompt : "",
    goal: c.goals.has(f.goal === "none" ? null : f.goal) ? f.goal : "",
    month: c.months.includes(f.month) ? f.month : "",
  };
}

export function byMonth(notes: Note[]): { month: ISODate; notes: Note[] }[] {
  const out: { month: ISODate; notes: Note[] }[] = [];
  for (const n of notes) {
    const month = `${n.note_date.slice(0, 7)}-01`;
    if (out.at(-1)?.month === month) out.at(-1)!.notes.push(n);
    else out.push({ month, notes: [n] });
  }
  return out;
}
