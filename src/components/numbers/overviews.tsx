"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { activityByDay } from "@/lib/achievements";
import { behind, recordsIn } from "@/lib/behind";
import { addDays, daysBetween, fmt, minDate, range, relativeDay } from "@/lib/dates";
import { goalOf } from "@/lib/hierarchy";
import { monthEnd, monthStats, periodStats, progressOn, recordedYears, yearMonths, type CategoryRow, type PeriodStats, type TimelineItem, type UnitMap } from "@/lib/numbers";
import { moveTo } from "@/lib/plot";
import { num } from "@/lib/progress";
import { PLAN_YEAR, type ISODate, type Workspace } from "@/lib/types";
import { hue } from "@/lib/theme";
import { useBuild } from "../use-build";
import { YearWall } from "../year-wall";
import { shiftMonth } from "../month-grid";
import { Ledger, Plot } from "./plot";
import { MilestoneStrip, STATE } from "./timeline";
import { Button, cx, Empty, Switcher } from "../ui";

/** One measure per column. Bars compare rows within a single column only. */
const COLUMNS: { key: keyof PeriodStats; label: string; show: (n: number) => string }[] = [
  { key: "things", label: "Things done", show: num }, { key: "activeDays", label: "Active days", show: num }, { key: "sessions", label: "Habit sessions", show: num },
  { key: "consistency", label: "Habit consistency", show: (n) => `${n}%` }, { key: "tasks", label: "Tasks done", show: num }, { key: "milestones", label: "Milestones done", show: num }, { key: "hours", label: "Hours logged", show: num },
];
function StatsTable({ caption, first, rows }: { caption: string; first: string; rows: { id: string; head: React.ReactNode; stats: PeriodStats | null; strong?: boolean }[] }) {
  const max = Math.max(1, ...rows.filter((r) => !r.strong).map((r) => r.stats?.things ?? 0));
  return (
    <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      {/* Lines sit on the cells, because a sticky cell hides lines drawn on its row. */}
      <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-left [&_tbody_tr:not(:last-child)>*]:border-b [&_tbody_tr>*]:border-line [&_thead_th]:border-b-2">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="align-bottom"><th scope="col" className="sticky left-0 bg-panel p-3">{first}</th>{COLUMNS.map((c) => <th key={c.key} scope="col" className={cx("p-3", c.key !== "things" && "text-right")}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className={r.strong ? "font-bold *:border-t-2 *:border-t-ink!" : undefined}>
            <th scope="row" className={cx("sticky left-0 bg-panel p-3", !r.strong && "font-semibold")}>{r.head}</th>
            {!r.stats ? <td colSpan={COLUMNS.length} className="data p-3 text-muted">Not yet</td> : COLUMNS.map((c) => {
              const v = r.stats![c.key];
              if (c.key === "things") return <td key={c.key} className="data min-w-40 p-3"><span className="flex items-center gap-3"><span className="w-10 text-right">{v}</span>{!r.strong && <span aria-hidden className="h-3 bg-mark" style={{ width: `${(Number(v) / max) * 6}rem` }} />}</span></td>;
              return <td key={c.key} className="data p-3 text-right">{v === null ? <span className="text-muted">Nothing due</span> : c.show(v)}</td>;
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

type Key = "things" | "activeDays" | "sessions" | "consistency" | "tasks" | "milestones" | "hours" | "goals";
const TILES: { key: Key; label: string; show: (n: number) => string }[] = [...COLUMNS as { key: Key; label: string; show: (n: number) => string }[], { key: "goals", label: "Goals completed", show: num }];
/** No sessions done out of five still has five to show. */
const opens = (k: Key, v: number | null) => (k === "consistency" ? v !== null : Boolean(v));
const isKey = (v: string): v is Key => TILES.some((t) => t.key === v);
const Measures = ({ value, onChange }: { value: Key; onChange: (k: Key) => void }) => (
  <label className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-semibold">Compare by</span>
    <select className="input w-auto font-semibold" value={value} onChange={(e) => { if (isKey(e.target.value)) onChange(e.target.value); }}>{TILES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
);

/** A bar for each category, one measure at a time. Opening one lists its records. */
export function Categories({ rows, part, units, from, to, today }: { rows: CategoryRow[]; part: (id: string) => Workspace; units: UnitMap; from: ISODate; to: ISODate; today: ISODate }) {
  const ref = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState<Key>("things"), [open, setOpen] = useState("");
  useBuild(ref, "");
  if (!rows.length) return <Empty title="No categories to compare">Add a category on the Year Map, then connect goals to it.</Empty>;
  const m = TILES.find((t) => t.key === key)!;
  const max = key === "consistency" ? 100 : Math.max(1, ...rows.map((r) => r.stats[key] ?? 0));
  return (
    <div ref={ref}>
      <Measures value={key} onChange={setKey} />
      <ul className="mb-6 grid gap-3">{rows.map((r) => {
        const v = r.stats[key], on = open === r.id && opens(key, v), text = v === null ? "Nothing due" : m.show(v);
        return (
          <li key={r.id} className="grid min-w-0 gap-2">
            <button type="button" aria-expanded={on} disabled={!opens(key, v)} onClick={() => setOpen(on ? "" : r.id)} className={cx("edged grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-1 border-2 border-ink bg-panel px-3 py-2 text-left disabled:cursor-default", on && "shadow-[inset_7px_0_0_var(--mark)]")}>
              <span className="min-w-0"><strong className="break-words">{r.name}</strong><span className="data ml-3 text-muted">{r.total ? `${r.done} of ${r.total} ${r.total === 1 ? "goal" : "goals"} complete` : "No goals"}</span></span>
              <span><span className="display text-2xl">{text}</span><span className="sr-only"> {m.label}</span></span>
              <span aria-hidden className="col-span-2 block h-6 border-b-2 border-ink">{Boolean(v) && <span className="on-scroll-wipe block h-full"><span className={cx("block h-full border-2 border-b-0 border-ink transition-[width] duration-300 ease-[steps(8)]", r.id === "none" && "hatch")} style={{ width: `${(v! / max) * 100}%`, backgroundColor: r.id === "none" ? undefined : hue(r.color) }} /></span>}</span>
            </button>
            {on && <Ledger title={`${r.name}: ${m.label.toLowerCase()}, ${text}`} newestFirst behind={behind(part(r.id), units, key, from, to, today)} onClose={() => setOpen("")} />}
          </li>
        );
      })}</ul>
      <AsTable><StatsTable caption="Work recorded in each category" first="Category" rows={rows.map((r) => ({ id: r.id, stats: r.stats, head: r.name }))} /></AsTable>
    </div>
  );
}
const AsTable = ({ children }: { children: React.ReactNode }) => <details><summary className="mb-2 inline-block font-medium underline underline-offset-4">Show every figure as a table</summary>{children}</details>;

export function Milestones({ items, ws, today }: { items: TimelineItem[]; ws: Workspace; today: ISODate }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <Empty title="No milestones here">Milestones completed in this range, and any still to do, appear here in date order.</Empty>;
  const next = items.findIndex((i) => i.state === "upcoming" || i.state === "undated");
  const cut = next < 0 ? items.length : next;
  // Centre the short view on today: the six before it and the six after.
  const start = all ? 0 : Math.max(0, Math.min(cut - 6, items.length - 12));
  const shown = items.slice(start, all ? undefined : start + 12);
  const count = (s: TimelineItem["state"]) => items.filter((i) => i.state === s).length;
  return (
    <>
      <p className="mb-4">{(Object.keys(STATE) as TimelineItem["state"][]).filter(count).map((s, i) => <span key={s}>{i > 0 && ", "}<strong>{count(s)}</strong> {STATE[s].toLowerCase()}</span>)}.</p>
      <MilestoneStrip items={items} ws={ws} today={today} />
      <h3 className="mb-3 text-lg font-bold">In date order</h3>
      <ol className="relative ml-2 border-l-4 border-ink">{shown.map((item, i) => {
        const goal = goalOf(ws, item.m);
        const marker = start + i === cut;
        return (
          <li key={item.m.id}>
            {marker && <p className="relative -left-1 mb-2 inline-block bg-accent px-3 py-1 font-bold">Today, {fmt(today, "d MMM")}</p>}
            <div className="relative grid gap-x-6 gap-y-0.5 pb-4 pl-7 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto]">
              <span aria-hidden className={cx("absolute top-0.5 -left-[13px] grid size-[22px] place-items-center border-2 border-ink text-sm leading-none font-bold", item.state === "done" ? "bg-accent" : item.state === "overdue" ? "bg-danger text-white" : "bg-paper", item.state === "undated" && "border-dashed")}>{item.state === "done" ? "✓" : item.state === "overdue" ? "!" : ""}</span>
              <span className="data pt-0.5">{item.date ? fmt(item.date) : "No date"}</span>
              <span className="min-w-0"><strong className="break-words">{item.m.title}</strong>{goal && <Link href={`/goals/${goal.id}`} className="block text-muted hover:underline">{goal.title}</Link>}</span>
              <span className={cx("sm:text-right", item.state === "overdue" && "font-semibold text-danger-ink")}>{STATE[item.state]}{item.date && item.state !== "done" && daysBetween(today, item.date) < 14 && <span className="data block font-normal">{relativeDay(item.date, today)}</span>}</span>
            </div>
          </li>
        );
      })}</ol>
      {items.length > 12 && <Button className="mt-2" variant="outline" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</Button>}
    </>
  );
}

export function MonthOverview({ ws, goalsFrom, units, month, today }: { ws: Workspace; goalsFrom: Workspace; units: UnitMap; month: ISODate; today: ISODate }) {
  const [at, setAt] = useState<number | null>(null), [open, setOpen] = useState<Key | ISODate | "">("");
  const key = month.slice(0, 7), prevKey = shiftMonth(month, -1).slice(0, 7);
  const now = monthStats(ws, units, key, today), before = monthStats(ws, units, prevKey, today);
  if (!now) return <Empty title={`${fmt(month, "MMMM")} hasn't started`}>Its figures appear once the month begins.</Empty>;
  if (!now.things && now.consistency === null) return <Empty title={`Nothing recorded in ${fmt(month, "MMMM")}`}>Completed work, habit sessions and logged progress for the month are summed up here.</Empty>;
  const end = minDate(monthEnd(key), today);
  const moved = goalsFrom.goals.filter((g) => g.status !== "archived").flatMap((g) => {
    const a = progressOn(goalsFrom, g, units, monthEnd(prevKey), today), b = progressOn(goalsFrom, g, units, end, today);
    return b === null || a === b ? [] : [{ g, a, b }];
  });
  const count = activityByDay(ws), days = range(month, end), i = days.indexOf(open), tile = TILES.find((t) => t.key === open);
  const text = (n: number) => `${n} ${n === 1 ? "thing" : "things"} done`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 @4xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 content-start gap-3">
        <ul className="grid grid-cols-2 border-t-2 border-l-2 border-ink bg-panel sm:grid-cols-4">{TILES.map((c) => {
          const v = now[c.key], p = before?.[c.key], on = open === c.key;
          return <li key={c.key} className="border-r-2 border-b-2 border-ink"><button type="button" aria-expanded={on} disabled={!opens(c.key, v)} onClick={() => setOpen(on ? "" : c.key)} className={cx("size-full p-3 text-left -outline-offset-4 enabled:hover:bg-shade disabled:cursor-default", on && "bg-accent text-coal hover:bg-accent!")}>
            <span key={`${key}${v}`} className="display cut mb-1 block text-4xl">{v === null ? "None due" : c.show(v)}</span>{c.label}<span className={cx("data block", !on && "text-muted")}>{p === undefined || p === null ? `Nothing due in ${fmt(`${prevKey}-01`, "MMM")}` : `${fmt(`${prevKey}-01`, "MMM")}: ${c.show(p)}`}</span></button></li>;
        })}</ul>
        {tile && opens(tile.key, now[tile.key]) && <Ledger key={tile.key} title={`${tile.label} in ${fmt(month, "MMMM")}: ${tile.show(now[tile.key]!)}`} behind={behind(ws, units, tile.key, month, end, today)} onClose={() => setOpen("")} />}
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 text-lg font-bold">Goals that moved</h3>
        {moved.length ? <ul className="border-t-2 border-ink">{moved.map(({ g, a, b }) => <li key={g.id} className="border-b border-line py-2">
          <div className="flex justify-between gap-4"><Link href={`/goals/${g.id}`} className="min-w-0 py-0.5 font-semibold hover:underline">{g.title}</Link><span className="data shrink-0 pt-0.5">{a === null ? "Started" : `${a}%`} to {b}%{g.progress_type === "habits" && " consistent"}</span></div>
          {/* Hatched is where it began the month, solid is the change. */}
          <span aria-hidden className="relative mt-1 block h-4 border-2 border-ink bg-field"><span className="hatch absolute inset-y-0 left-0" style={{ width: `${Math.min(a ?? 0, b)}%` }} /><span className={cx("absolute inset-y-0", b >= (a ?? 0) ? "cut bg-mark" : "border-2 border-dashed border-ink")} style={{ left: `${Math.min(a ?? 0, b)}%`, width: `${Math.abs(b - (a ?? 0))}%` }} /></span>
        </li>)}</ul> : <p>No goal&apos;s percentage changed this month.</p>}
      </div>
      <div className="grid min-w-0 gap-3 @4xl:col-span-2">
        <div><h3 className="mb-1.5 font-bold">Things done each day</h3><div className="panel p-3"><Plot label={`Things done each day in ${fmt(month, "MMMM")}`} marks={days.map((d) => ({ label: fmt(d, "d MMM"), full: fmt(d, "EEE d MMM yyyy"), value: count.get(d) ?? 0, text: text(count.get(d) ?? 0) }))} at={at} onAt={setAt} open={i < 0 ? null : i} onOpen={(k) => setOpen(k === i ? "" : days[k])} /></div></div>
        {i >= 0 && <Ledger title={`${fmt(days[i], "EEE d MMM yyyy")}: ${text(count.get(days[i]) ?? 0)}`} behind={{ records: recordsIn(ws, days[i], days[i]) }} onClose={() => setOpen("")} onPrev={i > 0 ? () => setOpen(days[i - 1]) : undefined} onNext={i < days.length - 1 ? () => setOpen(days[i + 1]) : undefined} />}
      </div>
    </div>
  );
}

export function YearOverview({ ws, units, today, days, onMonth }: { ws: Workspace; units: UnitMap; today: ISODate; days: Map<ISODate, number>; onMonth: (month: ISODate) => void }) {
  const years = recordedYears(ws, today);
  const current = Number(today.slice(0, 4));
  const [picked, setYear] = useState<number | null>(null);
  const [key, setKey] = useState<Key>("things"), [at, setAt] = useState<number | null>(null), [open, setOpen] = useState("");
  const year = picked && years.includes(picked) ? picked : years.includes(current) ? current : PLAN_YEAR;
  const end = minDate(`${year}-12-31`, today);
  const total = `${year}-01-01` > today ? null : periodStats(ws, units, `${year}-01-01`, end, today);
  const m = TILES.find((t) => t.key === key)!;
  const months = yearMonths(year).map((id) => ({ id, stats: monthStats(ws, units, id, today) }));
  const text = (s: PeriodStats | null) => (!s ? "Not yet" : s[key] === null ? "Nothing due" : `${m.show(s[key]!)} ${key === "consistency" ? "consistent" : m.label.toLowerCase()}`);
  const i = months.findIndex((x) => x.id === open);
  return (
    <>
      {years.length > 1 && <div className="mb-4 flex"><Switcher label="Year" value={String(year)} onChange={(y) => setYear(Number(y))} options={years.map((y) => ({ value: String(y), label: String(y) }))} /></div>}
      {!total ? <Empty title={`${year} hasn't started`}>All twelve months appear here from 1 January.</Empty> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <div className="grid min-w-0 gap-3">
            <div className="panel p-3"><Measures value={key} onChange={setKey} />
              <Plot label={`${m.label}, month by month`} unit={key === "consistency" ? "%" : ""} max={key === "consistency" ? 100 : undefined} marks={months.map((x) => ({ label: fmt(`${x.id}-01`, "MMM"), full: fmt(`${x.id}-01`, "MMMM yyyy"), value: x.stats ? x.stats[key] : null, text: text(x.stats), opens: x.stats ? opens(key, x.stats[key]) : false }))}
                at={at} onAt={setAt} open={i < 0 ? null : i} onOpen={(k) => setOpen(k === i ? "" : months[k].id)} /></div>
            {i >= 0 && months[i].stats && <Ledger title={`${fmt(`${open}-01`, "MMMM yyyy")}: ${text(months[i].stats)}`} behind={behind(ws, units, key, `${open}-01`, minDate(monthEnd(open), today), today)} onClose={() => setOpen("")} onPrev={i > 0 ? () => setOpen(months[i - 1].id) : undefined} onNext={months[i + 1]?.stats ? () => setOpen(months[i + 1].id) : undefined}>
              <Button size="sm" variant="outline" onClick={() => onMonth(`${open}-01`)}>See all of {fmt(`${open}-01`, "MMMM")}</Button></Ledger>}
          </div>
          {year === PLAN_YEAR && <Wall ws={ws} days={days} today={today} />}
          <AsTable><StatsTable caption={`${year} month by month`} first="Month" rows={[...months.map((x) => ({ id: x.id, head: fmt(`${x.id}-01`, "MMMM"), stats: x.stats })), { id: "total", head: end === `${year}-12-31` ? "Whole year" : "So far", stats: total, strong: true }]} /></AsTable>
        </div>
      )}
    </>
  );
}

/** The year in bricks, where any day can be opened. */
function Wall({ ws, days, today }: { ws: Workspace; days: Map<ISODate, number>; today: ISODate }) {
  const first = `${PLAN_YEAR}-01-01`, last = minDate(`${PLAN_YEAR}-12-31`, today), n = daysBetween(first, last) + 1;
  const [at, setAt] = useState<ISODate | null>(null), [open, setOpen] = useState<ISODate | null>(null);
  const day = at ?? open ?? last, count = days.get(day) ?? 0;
  const text = (d: ISODate) => `${fmt(d, "EEE d MMM yyyy")}: ${days.get(d) ?? "nothing"} recorded`;
  const find = (e: { target: EventTarget }) => { const d = (e.target as Element).closest("[data-day]")?.getAttribute("data-day"); return d && d <= last ? d : null; };
  const step = (by: number) => { const to = addDays(open!, by); return to < first || to > last ? undefined : () => setOpen(to); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (count) setOpen(day === open ? null : day); return; }
    const to = moveTo(e.key, daysBetween(first, day), n, 7);
    if (to !== null) { e.preventDefault(); setAt(addDays(first, to)); }
  };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="blueprint border-2 border-ink p-4">
        <div role="slider" tabIndex={0} aria-label={`${PLAN_YEAR}, day by day`} aria-valuemin={1} aria-valuemax={n} aria-valuenow={daysBetween(first, day) + 1} aria-valuetext={text(day)} onKeyDown={key} onBlur={() => setAt(null)}
          className="mx-auto w-full max-w-3xl cursor-pointer outline-offset-4" onPointerMove={(e) => { if (e.pointerType === "mouse") setAt(find(e)); }} onPointerLeave={() => setAt(null)} onClick={(e) => { const d = find(e); if (d) setOpen(d === open ? null : d); }}>
          <YearWall days={days} today={today} picked={at ?? open ?? undefined} className="w-full" /></div>
        <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-3 bg-paper px-2 py-1"><p className="font-semibold">{text(day)}</p>
          {count > 0 && <Button size="sm" variant="outline" aria-expanded={day === open} onClick={() => setOpen(day === open ? null : day)}>{day === open ? "Hide records" : "Show records"}</Button>}</div>
      </div>
      <p className="text-sm text-muted">Each filled brick is a day with recorded work that matches your filters.</p>
      {open && <Ledger title={text(open)} behind={{ records: recordsIn(ws, open, open) }} onClose={() => setOpen(null)} onPrev={step(-1)} onNext={step(1)} />}
    </div>
  );
}
