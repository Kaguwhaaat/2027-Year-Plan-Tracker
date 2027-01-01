"use client";

import { useCallback, useId, useRef, useState } from "react";
import { streakAt } from "@/lib/behind";
import { addDays, daysBetween, fmt, maxDate, range, weekStart } from "@/lib/dates";
import { describeSchedule, scheduleOn, type HabitData, type Unit } from "@/lib/habits";
import { DAY_LABEL, dayState, monthEnd, windowConsistency, type DayState } from "@/lib/numbers";
import { moveTo } from "@/lib/plot";
import type { ISODate } from "@/lib/types";
import { useBuild } from "../use-build";
import { cx } from "../ui";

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

/** The key. Choosing a state picks those days out on every calendar. */
export function HeatLegend({ only, onOnly }: { only: DayState | null; onOnly: (s: DayState | null) => void }) {
  const id = useId();
  const items: [DayState, string][] = [["done", "Done"], ["missed", "Missed"], ["free", "Not done, any day counts"], ["open", "Open today"], ["paused", "Paused"], ["off", "Not scheduled"]];
  return <ul aria-label="Pick out days" className="mb-4 flex flex-wrap gap-1.5 text-sm">{items.map(([s, l]) => <li key={s}><button type="button" aria-pressed={only === s} onClick={() => onOnly(only === s ? null : s)} className={cx("flex min-h-9 items-center gap-2 border-2 px-2 font-medium", only === s ? "border-ink bg-panel shadow-[3px_3px_0_var(--ink)]" : "border-line hover:border-ink")}><svg width="18" height="18" viewBox="-1 -1 18 18" aria-hidden><Hatch id={id} /><Cell x={0} y={0} s={16} state={s} hatch={id} /></svg>{l}</button></li>)}</ul>;
}

export function Heatmap({ d, only, units, from: rangeFrom, to, today, startsOn }: { d: HabitData; only: DayState | null; units: Unit[]; from: ISODate; to: ISODate; today: ISODate; startsOn: number }) {
  const hatch = useId();
  const [over, setOver] = useState<ISODate | null>(null), [kept, setKept] = useState<ISODate | null>(null);
  const ref = useRef<HTMLElement>(null);
  useBuild(ref, `${rangeFrom}${to}`);
  // Leave out the time before the habit existed.
  const from = maxDate(rangeFrom, [d.habit.start_date, ...d.logs.keys()].sort()[0]);
  const first = weekStart(from, startsOn);
  const weeks = Math.floor(daysBetween(first, to) / 7) + 1;
  const s = weeks <= 13 ? 22 : weeks <= 27 ? 14 : 13, step = s + (weeks <= 27 ? 3 : 2), top = 20;
  const cells = range(from, to).map((x) => ({ x, state: dayState(d, x, today) }));
  const day = over ?? (kept && kept >= from && kept <= to ? kept : null), run = day ? streakAt(units, day) : null;
  const done = cells.filter((c) => c.state === "done").length;
  const rate = windowConsistency(units, from, to, today);
  const at = (x: ISODate) => { const n = daysBetween(first, x); return { x: 1 + Math.floor(n / 7) * step, y: top + (n % 7) * step }; };
  const months = [...new Set(cells.map((c) => c.x.slice(0, 7)))];
  const labels = months.map((m) => ({ m, x: at(m === from.slice(0, 7) ? from : `${m}-01`).x })).filter((l, i, all) => !all[i + 1] || all[i + 1].x - l.x > 24);
  // Long ranges scroll sideways on small screens. Start at the newest week.
  const scroller = useRef<HTMLDivElement | null>(null);
  const toEnd = useCallback((el: HTMLDivElement | null) => { scroller.current = el; if (el) el.scrollLeft = el.scrollWidth; }, []);
  const pick = (e: { target: EventTarget }) => { const x = (e.target as Element).closest("[data-day]")?.getAttribute("data-day"); return x ?? null; };
  const near = (x: ISODate) => scroller.current?.scrollTo({ left: at(x).x - scroller.current.clientWidth / 2 });
  const log = day ? d.logs.get(day) : undefined;
  const h = d.habit;

  if (from > to) return <article className="panel min-w-0 p-4"><h3 className="text-lg font-bold">{h.name}</h3><p>Starts on {fmt(from)}, after this range.</p></article>;
  return (
    <article ref={ref} className="panel min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div><h3 className="text-lg font-bold">{h.name}</h3><p className="data text-muted">{h.status === "paused" ? "Paused" : h.status === "archived" ? "Archived" : describeSchedule(scheduleOn(d, today))}</p></div>
        <p><strong>{done}</strong> {done === 1 ? "session" : "sessions"}{rate !== null && <>, <strong>{rate}%</strong> consistent</>}</p>
      </div>
      <div className="flex">
      <svg width={36} height={top + 7 * step} aria-hidden className="shrink-0">{[0, 2, 4].map((i) => <text key={i} x={0} y={top + i * step + s * 0.75} className="data" fill="var(--muted)">{fmt(addDays(first, i), "EEE")}</text>)}</svg>
      <div ref={toEnd} key={`${from}${to}`} className="min-w-0 overflow-x-auto pb-1" tabIndex={0} role="slider" aria-label={`${h.name}, day by day`} aria-valuemin={1} aria-valuemax={cells.length} aria-valuenow={day ? daysBetween(from, day) + 1 : cells.length} aria-valuetext={day ? `${fmt(day, "EEE d MMM yyyy")}: ${DAY_LABEL[dayState(d, day, today)]}` : "No day chosen"}
        onKeyDown={(e) => {
          if (e.key === "Escape") return setKept(null);
          // Across is a week, down is a day, as it is drawn.
          const key = ({ ArrowRight: "ArrowDown", ArrowLeft: "ArrowUp", ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" } as Record<string, string>)[e.key] ?? e.key;
          const to = moveTo(key, kept ? daysBetween(from, kept) : cells.length - 1, cells.length, 7);
          if (to === null) return;
          e.preventDefault(); setOver(null); setKept(cells[to].x); near(cells[to].x);
        }}>
        <svg width={Math.max(2 + weeks * step, 30)} height={top + 7 * step} role="img" className="on-scroll-wipe block cursor-pointer"
          aria-label={`${h.name}, ${fmt(from)} to ${fmt(to)}: ${done} done, ${cells.filter((c) => c.state === "missed").length} missed.`}
          onPointerMove={(e) => { if (e.pointerType === "mouse") setOver(pick(e)); }} onClick={(e) => { const x = pick(e); setKept(x === kept ? null : x); }} onPointerLeave={() => setOver(null)}>
          <Hatch id={hatch} />
          {labels.map((l) => <text key={l.m} x={l.x} y={12} className="data" fill="var(--muted)">{fmt(`${l.m}-01`, "MMM")}</text>)}
          {cells.map((c) => c.state !== "outside" && <g key={c.x} className="heat" opacity={only && c.state !== only ? 0.18 : undefined}><Cell {...at(c.x)} s={s} state={c.state} hatch={hatch} day={c.x} /></g>)}
          {/* The streak the day belongs to, then the day itself. */}
          {run && run.length > 1 && cells.map((c) => c.state === "done" && c.x >= run.start && c.x <= run.end && <rect key={c.x} {...at(c.x)} width={s} height={s} fill="none" stroke="var(--ink)" strokeWidth={3} pointerEvents="none" />)}
          {day && <rect x={at(day).x - 2} y={at(day).y - 2} width={s + 4} height={s + 4} fill="none" stroke="var(--mark)" strokeWidth={4} pointerEvents="none" />}
        </svg>
      </div>
      </div>
      <p className="data mt-2 min-h-10 sm:min-h-5">{day ? `${fmt(day, "EEE d MMM yyyy")}: ${DAY_LABEL[dayState(d, day, today)]}${log?.completed && log.value ? `, ${log.value} ${h.unit || (h.tracking_method === "duration" ? "minutes" : "")}` : ""}${run && run.length > 1 ? `. ${run.kind === "week" ? "Week" : "Session"} ${run.nth} of ${run.length} in a row` : ""}${log?.note ? `. ${log.note}` : ""}` : "Choose a day to see it and the streak it belongs to."}</p>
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
