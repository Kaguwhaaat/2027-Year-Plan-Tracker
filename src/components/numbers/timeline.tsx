"use client";

import { Minus, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { addDays, daysBetween, fmt, relativeDay } from "@/lib/dates";
import { goalOf } from "@/lib/hierarchy";
import type { MilestoneState, TimelineItem } from "@/lib/numbers";
import { clusters, CLOSEST, panView, strip, viewTicks, zoomView, type View } from "@/lib/plot";
import type { ISODate, Workspace } from "@/lib/types";
import { useComposer } from "../forms/composer";
import { Button, cx } from "../ui";

export const STATE: Record<MilestoneState, string> = { done: "Completed", overdue: "Overdue", upcoming: "Upcoming", undated: "No date" };
const SIGN: Record<MilestoneState, string> = { done: "✓", overdue: "!", upcoming: "", undated: "" };

/** Milestones along the year, a row for each goal. Drag it, pinch it, scroll sideways, or use the buttons and keys. */
export function MilestoneStrip({ items, ws, today }: { items: TimelineItem[]; ws: Workspace; today: ISODate }) {
  const c = useComposer();
  const dated = items.filter((i): i is TimelineItem & { date: ISODate } => i.date !== null);
  const { start, total } = strip(dated.map((i) => i.date), today);
  const at = (d: ISODate) => daysBetween(start, d);
  const near = { from: at(today) - 45, days: 150 };
  const [asked, setView] = useState<View>(near);
  const view = panView(asked, 0, total); // the strip can shrink under a filter
  const [width, setWidth] = useState(600);
  const [picked, setPicked] = useState<string[]>([]);
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, number>()), moved = useRef(0);
  useEffect(() => {
    const el = box.current!;
    const size = new ResizeObserver(() => setWidth(el.clientWidth));
    size.observe(el);
    // Sideways scrolling moves the strip, Ctrl and scroll zooms it. Plain scrolling still moves the page.
    const wheel = (e: WheelEvent) => {
      const side = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
      if (e.ctrlKey) { e.preventDefault(); const b = el.getBoundingClientRect(); setView((v) => zoomView(panView(v, 0, total), Math.exp(e.deltaY / 300), (e.clientX - b.left) / b.width, total)); }
      else if (Math.abs(side) > Math.abs(e.shiftKey ? 0 : e.deltaY)) { e.preventDefault(); setView((v) => panView(v, (side / el.clientWidth) * v.days, total)); }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { size.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [total]);

  const zoom = (by: number, anchor = 0.5) => setView(zoomView(view, by, anchor, total));
  const down = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button) return; fingers.current.set(e.pointerId, e.clientX); if (fingers.current.size === 1) moved.current = 0; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (was === undefined) return;
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1], b = e.currentTarget.getBoundingClientRect();
    fingers.current.set(e.pointerId, e.clientX);
    moved.current += Math.abs(e.clientX - was);
    if (moved.current < 5) return;
    setHeld(true);
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    setView((v) => {
      if (other === undefined) return panView(v, ((was - e.clientX) / b.width) * v.days, total);
      const before = Math.max(20, Math.abs(was - other)), after = Math.max(20, Math.abs(e.clientX - other));
      return zoomView(v, before / after, ((e.clientX + other) / 2 - b.left) / b.width, total);
    });
  };
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); if (!fingers.current.size) setHeld(false); };

  const lanes = new Map<string, typeof dated>();
  for (const i of dated) { const id = goalOf(ws, i.m)?.id ?? "none"; lanes.set(id, [...(lanes.get(id) ?? []), i]); }
  const rows = [...lanes].map(([id, list]) => ({ id, goal: ws.goals.find((g) => g.id === id), list }));
  const x = (d: ISODate) => (at(d) - view.from) / view.days;
  const shown = items.filter((i) => picked.includes(i.m.id));
  const ticks = viewTicks(start, view, Math.max(3, Math.floor(width / 76)));
  const whole = view.days >= total, close = view.days <= Math.min(CLOSEST, total);
  const glide = held ? undefined : "transition-[left] duration-200 ease-[steps(6)]";
  const now = x(today);
  return (
    <div className="mb-6">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" aria-label="Zoom in" title="Zoom in" disabled={close} onClick={() => zoom(0.6)}><Plus className="size-4" /></Button>
        <Button size="sm" variant="outline" aria-label="Zoom out" title="Zoom out" disabled={whole} onClick={() => zoom(1 / 0.6)}><Minus className="size-4" /></Button>
        <Button size="sm" variant="outline" onClick={() => setView({ ...near, days: Math.min(near.days, view.days), from: at(today) - Math.min(near.days, view.days) * 0.3 })}>Today</Button>
        <Button size="sm" variant="outline" disabled={whole} onClick={() => setView({ from: 0, days: total })}>Show all</Button>
        <p className="data ml-auto text-muted" aria-live="polite">{fmt(addDays(start, Math.round(view.from)))} to {fmt(addDays(start, Math.round(view.from + view.days)))}</p>
      </div>
      <div ref={box} data-drag tabIndex={0} role="group" aria-label="Milestone timeline. Arrow keys move it, plus and minus zoom. The same milestones are listed below."
        className={cx("blueprint relative touch-pan-y overflow-hidden border-3 border-ink select-none", held ? "cursor-grabbing" : "cursor-grab")}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => { if (moved.current >= 5) { e.preventDefault(); e.stopPropagation(); moved.current = 0; } }}
        onKeyDown={(e) => {
          const go: Record<string, () => void> = { ArrowLeft: () => setView(panView(view, -view.days / 5, total)), ArrowRight: () => setView(panView(view, view.days / 5, total)), "+": () => zoom(0.6), "=": () => zoom(0.6), "-": () => zoom(1 / 0.6), Home: () => setView({ ...view, from: 0 }), End: () => setView(panView(view, total, total)) };
          if (!go[e.key] || e.ctrlKey || e.metaKey) return;
          e.preventDefault(); go[e.key]();
        }}>
        <div aria-hidden className="data relative h-7 border-b-2 border-ink bg-panel">{ticks.map((t) => <span key={t.date} className={cx("absolute inset-y-0 border-l-2 border-ink pt-1 pl-1.5 whitespace-nowrap", glide)} style={{ left: `${t.at * 100}%` }}>{t.label}</span>)}</div>
        <div className="relative">
          {now >= 0 && now <= 1 && <span className={cx("pointer-events-none absolute inset-y-0 z-10 w-1 -translate-x-1/2 bg-main", glide)} style={{ left: `${now * 100}%` }}><span className={cx("data absolute bottom-0 bg-main px-1 text-white", now > 0.85 ? "right-0" : "left-0")}>Today</span></span>}
          {rows.map(({ id, goal, list }) => (
            <div key={id} className="border-b-2 border-line pt-2 last:border-0 last:pb-5">
              <p className="relative z-10 px-3 text-sm font-semibold"><span className="bg-paper px-1">{goal?.title ?? "No goal"}</span></p>
              <div className="relative h-12"><span className="absolute top-1/2 h-1 w-full -translate-y-1/2 bg-ink" />
                {clusters(list.map((i) => ({ i, at: x(i.date) * width })), 30).map((group) => {
                  const place = group.reduce((n, g) => n + g.at, 0) / group.length, first = group[0].i, ids = group.map((g) => g.i.m.id), on = ids.some((k) => picked.includes(k));
                  if (place < -20 || place > width + 20) return null;
                  const states = new Set(group.map((g) => g.i.state)), state = states.size === 1 ? first.state : null;
                  return (
                    <button key={first.m.id} type="button" aria-expanded={on} title={group.map((g) => g.i.m.title).join(", ")}
                      aria-label={group.length > 1 ? `${group.length} milestones, ${fmt(first.date)} to ${fmt(group.at(-1)!.i.date)}` : `${first.m.title}, ${fmt(first.date)}, ${STATE[first.state].toLowerCase()}`}
                      onClick={() => {
                        setPicked(on ? [] : ids);
                        const a = at(first.date), z = at(group.at(-1)!.i.date);
                        if (!on && z > a) setView(panView({ from: a - (z - a), days: Math.max(CLOSEST, (z - a) * 3) }, 0, total));
                      }}
                      className={cx("group absolute top-1/2 z-20 grid size-11 -translate-1/2 place-items-center", glide)} style={{ left: place }}>
                      <span className={cx("grid place-items-center border-3 border-ink leading-none font-bold transition-transform duration-100 group-hover:scale-125", group.length > 1 ? "h-7 min-w-7 px-1" : first.m.kind === "project" ? "size-6" : "size-5.5 rotate-45",
                        state === "done" ? "bg-accent text-coal" : state === "overdue" ? "bg-danger text-white" : "bg-field text-ink", on && "scale-125 outline-3 outline-offset-2 outline-ink")}>
                        {group.length > 1 ? group.length : <span className={cx("text-sm", first.m.kind !== "project" && "-rotate-45")}>{SIGN[first.state]}</span>}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {!rows.length && <p className="p-4">None of these milestones has a date yet.</p>}
        </div>
      </div>
      {shown.length > 0 && <div className="ledger mt-3 border-3 border-ink bg-panel" role="region" aria-label="Chosen milestones"><ul className="divide-y-2 divide-ink">{shown.map(({ m, date, state }) => {
        const goal = goalOf(ws, m), tasks = ws.tasks.filter((t) => t.milestone_id === m.id);
        return (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-3">
            <div className="min-w-0"><strong className="text-lg break-words">{m.title}</strong>
              <p>{STATE[state]}{date && <>, {fmt(date)}{state !== "done" && ` (${relativeDay(date, today).toLowerCase()})`}</>}{tasks.length > 0 && `. ${tasks.filter((t) => t.completed_on).length} of ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} done`}</p>
              {goal && <Link href={`/goals/${goal.id}`} className="inline-block py-0.5 underline underline-offset-4">{goal.title}</Link>}</div>
            <Button size="sm" variant="outline" onClick={() => c.edit({ type: "milestone", id: m.id })}><Pencil className="size-4" />Edit</Button>
          </li>
        );
      })}</ul></div>}
      <p className="mt-2 text-sm text-muted">Drag to move along. Choose a mark to see it, or a number to open out the milestones it holds.</p>
    </div>
  );
}
