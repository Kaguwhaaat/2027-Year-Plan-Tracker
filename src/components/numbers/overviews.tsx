"use client";

import Link from "next/link";
import { useState } from "react";
import { daysBetween, fmt, minDate, relativeDay } from "@/lib/dates";
import { goalOf } from "@/lib/hierarchy";
import { monthEnd, monthStats, periodStats, progressOn, recordedYears, yearMonths, type CategoryRow, type PeriodStats, type TimelineItem, type UnitMap } from "@/lib/numbers";
import { num } from "@/lib/progress";
import { PLAN_YEAR, type ISODate, type Workspace } from "@/lib/types";
import { hue } from "@/lib/theme";
import { YearWall } from "../year-wall";
import { shiftMonth } from "../month-grid";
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

export function Categories({ rows }: { rows: CategoryRow[] }) {
  if (!rows.length) return <Empty title="No categories to compare">Add a category on the Year Map, then connect goals to it.</Empty>;
  return <StatsTable caption="Work recorded in each category" first="Category" rows={rows.map((r) => ({
    id: r.id, stats: r.stats,
    head: <span className="flex items-start gap-3"><span aria-hidden className={cx("mt-1 size-4 shrink-0 border-2 border-ink", r.id === "none" && "hatch")} style={{ backgroundColor: hue(r.color) }} /><span>{r.name}<span className="data block font-normal text-muted">{r.total ? `${r.done} of ${r.total} ${r.total === 1 ? "goal" : "goals"} complete` : "No goals"}</span></span></span>,
  }))} />;
}

const STATE = { done: "Completed", overdue: "Overdue", upcoming: "Upcoming", undated: "No date" };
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
  const key = month.slice(0, 7), prevKey = shiftMonth(month, -1).slice(0, 7);
  const now = monthStats(ws, units, key, today), before = monthStats(ws, units, prevKey, today);
  if (!now) return <Empty title={`${fmt(month, "MMMM")} hasn't started`}>Its figures appear once the month begins.</Empty>;
  if (!now.things && now.consistency === null) return <Empty title={`Nothing recorded in ${fmt(month, "MMMM")}`}>Completed work, habit sessions and logged progress for the month are summed up here.</Empty>;
  const end = minDate(monthEnd(key), today);
  const moved = goalsFrom.goals.filter((g) => g.status !== "archived").flatMap((g) => {
    const a = progressOn(goalsFrom, g, units, monthEnd(prevKey), today), b = progressOn(goalsFrom, g, units, end, today);
    return b === null || a === b ? [] : [{ g, a, b }];
  });
  return (
    <div className="grid gap-6 @4xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <dl className="grid grid-cols-2 border-t-2 border-l-2 border-ink bg-panel sm:grid-cols-4">
        {[...COLUMNS, { key: "goals" as const, label: "Goals completed", show: num }].map((c) => {
          const v = now[c.key], p = before?.[c.key];
          return <div key={c.key} className="flex flex-col-reverse justify-end border-r-2 border-b-2 border-ink p-4"><dt>{c.label}<span className="data block text-muted">{p === undefined || p === null ? `Nothing due in ${fmt(`${prevKey}-01`, "MMM")}` : `${fmt(`${prevKey}-01`, "MMM")}: ${c.show(p)}`}</span></dt><dd className="display mb-1 text-4xl">{v === null ? "None due" : c.show(v)}</dd></div>;
        })}
      </dl>
      <div>
        <h3 className="mb-2 text-lg font-bold">Goals that moved</h3>
        {moved.length ? <ul className="border-t-2 border-ink">{moved.map(({ g, a, b }) => <li key={g.id} className="flex justify-between gap-4 border-b border-line py-2"><Link href={`/goals/${g.id}`} className="min-w-0 py-0.5 font-semibold hover:underline">{g.title}</Link><span className="data shrink-0 pt-0.5">{a === null ? "Started" : `${a}%`} to {b}%{g.progress_type === "habits" && " consistent"}</span></li>)}</ul>
          : <p>No goal&apos;s percentage changed this month.</p>}
      </div>
    </div>
  );
}

export function YearOverview({ ws, units, today, days }: { ws: Workspace; units: UnitMap; today: ISODate; days: Map<ISODate, number> }) {
  const years = recordedYears(ws, today);
  const current = Number(today.slice(0, 4));
  const [picked, setYear] = useState<number | null>(null);
  const year = picked && years.includes(picked) ? picked : years.includes(current) ? current : PLAN_YEAR;
  const end = minDate(`${year}-12-31`, today);
  const total = `${year}-01-01` > today ? null : periodStats(ws, units, `${year}-01-01`, end, today);
  return (
    <>
      {years.length > 1 && <div className="mb-4 flex"><Switcher label="Year" value={String(year)} onChange={(y) => setYear(Number(y))} options={years.map((y) => ({ value: String(y), label: String(y) }))} /></div>}
      {!total ? <Empty title={`${year} hasn't started`}>All twelve months appear here from 1 January.</Empty> : (
        <div className="grid gap-6">
          {year === PLAN_YEAR && <div className="blueprint border-2 border-ink p-5"><YearWall days={days} today={today} className="mx-auto w-full max-w-3xl" /><p className="mt-3 bg-paper font-medium">Each red brick is a day with recorded work that matches your filters.</p></div>}
          <StatsTable caption={`${year} month by month`} first="Month" rows={[...yearMonths(year).map((m) => ({ id: m, head: fmt(`${m}-01`, "MMMM"), stats: monthStats(ws, units, m, today) })), { id: "total", head: end === `${year}-12-31` ? "Whole year" : "So far", stats: total, strong: true }]} />
        </div>
      )}
    </>
  );
}
