"use client";

import { useCallback, useId, useState } from "react";
import { addDays, daysBetween, fmt, maxDate, range, weekStart } from "@/lib/dates";
import { describeSchedule, scheduleOn, type HabitData, type Unit } from "@/lib/habits";
import { DAY_LABEL, dayState, monthEnd, windowConsistency, type DayState } from "@/lib/numbers";
import type { ISODate } from "@/lib/types";

const FILL: Record<DayState, string> = { done: "var(--accent)", missed: "var(--field)", off: "url(#hatch)", paused: "var(--line)", free: "var(--field)", open: "var(--field)", outside: "none" };
/** Each state has its own mark as well as its own fill, so colour is never the only clue. */
function Cell({ x, y, s, state, hatch, day }: { x: number; y: number; s: number; state: DayState; hatch: string; day?: ISODate }) {
  const c = s / 2;
  return (
    <g data-day={day} transform={`translate(${x} ${y})`}>
      <rect width={s} height={s} fill={state === "off" ? `url(#${hatch})` : FILL[state]} stroke={state === "off" ? "var(--line)" : "var(--ink)"} strokeWidth={state === "done" ? 1.5 : 1} />
      {state === "missed" && <path d={`M${s * 0.28} ${s * 0.28}L${s * 0.72} ${s * 0.72}M${s * 0.72} ${s * 0.28}L${s * 0.28} ${s * 0.72}`} stroke="var(--danger-ink)" strokeWidth={1.8} />}
      {state === "paused" && <path d={`M${s * 0.38} ${s * 0.28}V${s * 0.72}M${s * 0.62} ${s * 0.28}V${s * 0.72}`} stroke="var(--ink)" strokeWidth={1.4} />}
      {state === "open" && <circle cx={c} cy={c} r={s * 0.16} fill="var(--ink)" />}
    </g>
  );
}
const Hatch = ({ id }: { id: string }) => <defs><pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="var(--line)" strokeWidth="1.4" /></pattern></defs>;

export function HeatLegend() {
  const id = useId();
  const items: [DayState, string][] = [["done", "Done"], ["missed", "Missed"], ["free", "Not done, any day counts"], ["open", "Open today"], ["paused", "Paused"], ["off", "Not scheduled"]];
  return <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{items.map(([s, l]) => <li key={s} className="flex items-center gap-2"><svg width="18" height="18" viewBox="-1 -1 18 18" aria-hidden><Hatch id={id} /><Cell x={0} y={0} s={16} state={s} hatch={id} /></svg>{l}</li>)}</ul>;
}

export function Heatmap({ d, units, from: rangeFrom, to, today, startsOn }: { d: HabitData; units: Unit[]; from: ISODate; to: ISODate; today: ISODate; startsOn: number }) {
  const hatch = useId();
  const [day, setDay] = useState<ISODate | null>(null);
  // Leave out the time before the habit existed.
  const from = maxDate(rangeFrom, [d.habit.start_date, ...d.logs.keys()].sort()[0]);
  const first = weekStart(from, startsOn);
  const weeks = Math.floor(daysBetween(first, to) / 7) + 1;
  const s = weeks <= 13 ? 22 : weeks <= 27 ? 14 : 13, step = s + (weeks <= 27 ? 3 : 2), top = 20;
  const cells = range(from, to).map((x) => ({ x, state: dayState(d, x, today) }));
  const done = cells.filter((c) => c.state === "done").length;
  const rate = windowConsistency(units, from, to, today);
  const at = (x: ISODate) => { const n = daysBetween(first, x); return { x: 1 + Math.floor(n / 7) * step, y: top + (n % 7) * step }; };
  const months = [...new Set(cells.map((c) => c.x.slice(0, 7)))];
  const labels = months.map((m) => ({ m, x: at(m === from.slice(0, 7) ? from : `${m}-01`).x })).filter((l, i, all) => !all[i + 1] || all[i + 1].x - l.x > 24);
  // Long ranges scroll sideways on small screens. Start at the newest week.
  const toEnd = useCallback((el: HTMLDivElement | null) => { if (el) el.scrollLeft = el.scrollWidth; }, []);
  const pick = (e: { target: EventTarget }) => { const x = (e.target as Element).closest("[data-day]")?.getAttribute("data-day"); if (x) setDay(x); };
  const log = day ? d.logs.get(day) : undefined;
  const h = d.habit;

  if (from > to) return <article className="panel min-w-0 p-4"><h3 className="text-lg font-bold">{h.name}</h3><p>Starts on {fmt(from)}, after this range.</p></article>;
  return (
    <article className="panel min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div><h3 className="text-lg font-bold">{h.name}</h3><p className="data text-muted">{h.status === "paused" ? "Paused" : h.status === "archived" ? "Archived" : describeSchedule(scheduleOn(d, today))}</p></div>
        <p><strong>{done}</strong> {done === 1 ? "session" : "sessions"}{rate !== null && <>, <strong>{rate}%</strong> consistent</>}</p>
      </div>
      <div className="flex">
      <svg width={36} height={top + 7 * step} aria-hidden className="shrink-0">{[0, 2, 4].map((i) => <text key={i} x={0} y={top + i * step + s * 0.75} className="data" fill="var(--muted)">{fmt(addDays(first, i), "EEE")}</text>)}</svg>
      <div ref={toEnd} key={`${from}${to}`} className="min-w-0 overflow-x-auto pb-1" tabIndex={0} role="region" aria-label={`${h.name} calendar`}>
        <svg width={Math.max(2 + weeks * step, 30)} height={top + 7 * step} role="img" className="block"
          aria-label={`${h.name}, ${fmt(from)} to ${fmt(to)}: ${done} done, ${cells.filter((c) => c.state === "missed").length} missed.`}
          onPointerMove={pick} onClick={pick} onPointerLeave={(e) => e.pointerType === "mouse" && setDay(null)}>
          <Hatch id={hatch} />
          {labels.map((l) => <text key={l.m} x={l.x} y={12} className="data" fill="var(--muted)">{fmt(`${l.m}-01`, "MMM")}</text>)}
          {cells.map((c) => c.state !== "outside" && <Cell key={c.x} {...at(c.x)} s={s} state={c.state} hatch={hatch} day={c.x} />)}
        </svg>
      </div>
      </div>
      <p className="data mt-2 min-h-10 sm:min-h-5">{day ? `${fmt(day, "EEE d MMM yyyy")}: ${DAY_LABEL[dayState(d, day, today)]}${log?.completed && log.value ? `, ${log.value} ${h.unit || (h.tracking_method === "duration" ? "minutes" : "")}` : ""}${log?.note ? `. ${log.note}` : ""}` : "Point at a day, or tap it, for details."}</p>
      <details>
        <summary className="inline-block text-sm font-medium underline underline-offset-4">Show as table</summary>
        <table className="data mt-2 w-full border-t-2 border-ink">
          <caption className="sr-only">{h.name} by month</caption>
          <thead><tr className="border-b border-ink"><th scope="col" className="py-1 text-left">Month</th><th scope="col" className="text-right">Sessions</th><th scope="col" className="text-right">Consistency</th></tr></thead>
          <tbody>{months.map((m) => {
            const a = m === from.slice(0, 7) ? from : `${m}-01`, b = m === to.slice(0, 7) ? to : monthEnd(m);
            const r = windowConsistency(units, a, b, today);
            return <tr key={m} className="border-b border-line"><th scope="row" className="py-1 text-left font-normal">{fmt(`${m}-01`, "MMMM yyyy")}</th><td className="text-right">{cells.filter((c) => c.state === "done" && c.x.startsWith(m)).length}</td><td className="text-right">{r === null ? "Nothing due" : `${r}%`}</td></tr>;
          })}</tbody>
        </table>
      </details>
    </article>
  );
}
