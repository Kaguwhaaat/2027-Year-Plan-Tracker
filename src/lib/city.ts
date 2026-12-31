import { addDays, range } from "./dates";
import type { Period } from "./reports";
import type { ISODate } from "./types";

/** One plot of the concrete city. Null means its day or week hasn't come yet, so nothing stands there. */
export interface Tower { from: ISODate; value: number | null }

/** A month has a tower for every day; a year has one for every seven days from 1 January. The taller, the more was done. */
export function cityPlan(days: Map<ISODate, number>, p: Period): Tower[] {
  const size = p.kind === "year" ? 7 : 1;
  const all = range(p.from, p.end);
  return Array.from({ length: Math.ceil(all.length / size) }, (_, i) => {
    const from = all[i * size];
    if (from > p.to) return { from, value: null };
    const until = addDays(from, size - 1);
    return { from, value: range(from, until < p.to ? until : p.to).reduce((sum, d) => sum + (days.get(d) ?? 0), 0) };
  });
}
export const cityCaption = (p: Period) => `One tower for each ${p.kind === "year" ? "week" : "day"}. The taller it is, the more you did.`;
