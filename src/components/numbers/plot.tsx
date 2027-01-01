"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { KIND_LABEL, type Behind, type Done, type RecordKind } from "@/lib/behind";
import { fmt } from "@/lib/dates";
import { moveTo, named, scale } from "@/lib/plot";
import { useBuild } from "../use-build";
import { Button, cx, IconButton } from "../ui";

/** One mark on a chart. `text` is its value in words, `full` its name in full. A null value was never measured. `opens` says there are records to show, when a value alone doesn't tell. */
export interface Mark { label: string; full: string; value: number | null; text: string; opens?: boolean }
const opens = (m: Mark) => m.opens ?? Boolean(m.value);
interface PlotProps {
  label: string; marks: Mark[]; kind?: "bar" | "line"; unit?: string; max?: number; step?: boolean; height?: number;
  /** The mark pointed at, when several charts share it. */
  at: number | null; onAt: (i: number | null) => void;
  /** The mark whose records are showing. */
  open: number | null; onOpen: (i: number) => void;
}

/** A chart to point at, drag along or step through. The same numbers sit underneath as a table. */
export function Plot({ label, marks, kind = "bar", unit = "", max, step, height = 180, at, onAt, open, onOpen }: PlotProps) {
  const ref = useRef<HTMLElement>(null), touch = useRef(false);
  useBuild(ref, kind);
  const n = marks.length;
  // The mark pointed at, else the one opened, else the newest that has something to show.
  const newest = marks.reduce((found, m, k) => (m.value !== null && (m.value || opens(m)) ? k : found), -1);
  const i = Math.max(0, Math.min(n - 1, at ?? open ?? (newest < 0 ? n - 1 : newest))), mark = marks[i];
  const { top, ticks } = max ? { top: max, ticks: [0, 1, 2, 3, 4].map((k) => (max / 4) * k) } : scale(Math.max(0, ...marks.map((m) => m.value ?? 0)));
  const names = new Set(named(n)), few = new Set(named(n, 4)); // a narrow chart has room for fewer
  const x = (k: number) => ((k + 0.5) / n) * 100, y = (v: number) => 100 - (v / top) * 100;
  const points = marks.flatMap((m, k) => (m.value === null ? [] : [{ k, v: m.value }]));
  const corners = points.flatMap(({ k, v }, j) => (step && j ? [[x(k), y(points[j - 1].v)], [x(k), y(v)]] : [[x(k), y(v)]]));
  const line = corners.map(([a, b], j) => `${j ? "L" : "M"}${a.toFixed(2)} ${b.toFixed(2)}`).join("");
  const under = corners.length > 1 ? `polygon(${[[corners[0][0], 100], ...corners, [corners.at(-1)![0], 100]].map(([a, b]) => `${a.toFixed(2)}% ${b.toFixed(2)}%`).join(",")})` : undefined;
  // Small whole numbers are laid one brick each.
  const bricks = kind === "bar" && !unit && top <= 30;

  const find = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); onAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.left) / b.width) * n)))); };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (opens(mark)) onOpen(i); return; }
    const to = moveTo(e.key, i, n);
    if (to !== null) { e.preventDefault(); onAt(to); }
  };
  return (
    <figure ref={ref} className="@container">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
        <p className="min-w-0 leading-snug"><span className="data block text-muted">{mark.full}</span><strong>{mark.text}</strong></p>
        {!opens(mark) && mark.value !== null && mark.opens === false && <span className="data shrink-0 text-muted">No new records</span>}
        {opens(mark) && <Button size="sm" variant="outline" className="shrink-0" aria-expanded={open === i} onClick={() => onOpen(i)}>{open === i ? "Hide records" : "Show records"}</Button>}
      </div>
      <div className="flex gap-2">
        <div aria-hidden className="data relative w-9 shrink-0 text-right text-muted" style={{ height }}>{ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${y(t)}%` }}>{t}{unit}</span>)}</div>
        <div className="relative min-w-0 flex-1">
          <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1} aria-valuetext={`${mark.full}: ${mark.text}`} data-drag
            className="relative cursor-pointer touch-pan-y border-b-2 border-ink outline-offset-4" style={{ height }} onKeyDown={key} onBlur={() => onAt(null)}
            onPointerDown={(e) => { touch.current = e.pointerType !== "mouse"; find(e); }} onPointerMove={find} onPointerLeave={(e) => { if (e.pointerType === "mouse") onAt(null); }}
            onClick={() => { if (!touch.current && opens(mark)) onOpen(i); }}>
            {ticks.slice(1).map((t) => <span key={t} className="absolute inset-x-0 border-t border-shade" style={{ top: `${y(t)}%` }} />)}
            <span className="absolute inset-y-0 bg-shade" style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }} />
            <div className="on-scroll-plot absolute inset-0">
              {kind === "bar" ? marks.map((m, k) => (
                <span key={k} className="absolute inset-y-0 flex items-end justify-center" style={{ left: `${(k / n) * 100}%`, width: `${100 / n}%` }}>
                  <span className={cx("plot-bar block w-[72%] max-w-10", bricks && "bricked", k === i ? "bg-accent" : "bg-mark", k === i && Boolean(m.value) && "outline-2 outline-ink")}
                    style={{ height: `${((m.value ?? 0) / top) * 100}%`, "--i": k, "--bricks": m.value || 1 } as React.CSSProperties} />
                </span>
              )) : <div className="plot-line absolute inset-0">
                {under && <div className="plot-moves hatch absolute inset-0" style={{ clipPath: under }} />}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible"><path className="plot-moves" d={line} style={{ d: `path("${line}")` } as React.CSSProperties} fill="none" stroke="var(--mark)" strokeWidth={3} strokeLinejoin="bevel" vectorEffect="non-scaling-stroke" /></svg>
                {points.map(({ k, v }) => (n <= 27 || k === i) && <span key={k} className={cx("plot-moves absolute -translate-1/2", k === i ? "z-10 size-4 border-2 border-ink bg-accent" : marks[k].opens === false ? "size-1 bg-mark" : "size-2 bg-mark")} style={{ left: `${x(k)}%`, top: `${y(v)}%` }} />)}
              </div>}
            </div>
          </div>
          <div aria-hidden className="data relative mt-1 h-5 text-muted">{marks.map((m, k) => (names.has(k) || few.has(k)) && <span key={k} className={cx("absolute whitespace-nowrap", !few.has(k) && "hidden @sm:block", !names.has(k) && "@sm:hidden", x(k) > 92 ? "-translate-x-full" : x(k) > 8 && "-translate-x-1/2")} style={{ left: x(k) > 92 ? "100%" : x(k) > 8 ? `${x(k)}%` : 0 }}>{m.label}</span>)}</div>
        </div>
      </div>
      <figcaption>
        <details className="mt-1">
          <summary className="inline-block text-sm font-medium underline underline-offset-4">Show as table</summary>
          <table className="data mt-2 w-full border-t-2 border-ink">
            <caption className="sr-only">{label}</caption>
            <tbody>{marks.map((m, k) => <tr key={k} className="border-b border-line"><th scope="row" className="py-1 text-left font-normal">{m.full}</th><td className="text-right">{m.text}</td></tr>)}</tbody>
          </table>
        </details>
      </figcaption>
    </figure>
  );
}

const SIGN: Record<RecordKind, string> = { session: "✓", task: "✓", milestone: "◆", goal: "★", entry: "+" };
const MOST = 12;
/** What a mark was counted from. It opens under the chart's row and spans it. */
export function Ledger({ title, behind, onClose, onPrev, onNext, children, newestFirst }: {
  title: string; behind: Behind; onClose: () => void; onPrev?: () => void; onNext?: () => void; children?: ReactNode; newestFirst?: boolean;
}) {
  const ref = useRef<HTMLElement>(null), from = useRef<Element | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { from.current = document.activeElement; ref.current?.scrollIntoView({ block: "nearest" }); }, []);
  const close = () => { onClose(); (from.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  const records = "records" in behind ? (newestFirst ? [...behind.records].reverse() : behind.records) : [];
  const days = new Map<string, Done[]>();
  for (const r of all ? records : records.slice(0, MOST)) days.set(r.date, [...(days.get(r.date) ?? []), r]);
  return (
    <section ref={ref} aria-label={title} className="ledger col-span-full min-w-0 scroll-my-3 border-3 border-ink bg-panel" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <div className="flex items-center gap-1 bg-ink py-1 pr-1 pl-3 text-paper">
        <h4 className="min-w-0 flex-1 py-1 font-bold" aria-live="polite">{title}</h4>
        {(onPrev || onNext) && <><IconButton label="Earlier" className="on-ink disabled:opacity-40" disabled={!onPrev} onClick={onPrev}><ChevronLeft className="size-5" /></IconButton>
          <IconButton label="Later" className="on-ink disabled:opacity-40" disabled={!onNext} onClick={onNext}><ChevronRight className="size-5" /></IconButton></>}
        <IconButton label="Close records" className="on-ink" onClick={close}><X className="size-5" /></IconButton>
      </div>
      {"judged" in behind ? (behind.judged.length ? <ul className="divide-y divide-line">{behind.judged.map(({ habit, done, due }) => (
        <li key={habit.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-2"><strong className="min-w-0 break-words">{habit.name}</strong><span className="data">{done} of {due} sessions</span>
          <span aria-hidden className="col-span-2 flex h-3 gap-0.5">{due <= 60 ? Array.from({ length: due }, (_, k) => <span key={k} className={cx("max-w-6 flex-1 border border-ink", k < done ? "bg-accent" : "hatch")} />) : <span className="h-full w-full border border-ink"><span className="block h-full bg-accent" style={{ width: `${(done / due) * 100}%` }} /></span>}</span></li>
      ))}</ul> : <p className="px-3 py-3">No session was due.</p>)
        : !records.length ? <p className="px-3 py-3">Nothing was recorded.</p>
          : <div className="grid gap-x-6 @3xl:grid-cols-2">{[...days].map(([date, list]) => (
            <div key={date} className="border-b border-line px-3 py-2">
              <p className="data text-muted">{fmt(date, "EEE d MMM yyyy")}</p>
              <ul>{list.map((r) => (
                <li key={`${r.kind}${r.id}`} className="grid grid-cols-[1.5rem_minmax(0,1fr)] py-1"><span aria-hidden className="font-bold">{SIGN[r.kind]}</span>
                  <span className="min-w-0"><strong className="break-words">{r.title}</strong>{r.detail && <span className="data ml-2 break-words">{r.detail}</span>}
                    <span className="block text-sm text-muted">{KIND_LABEL[r.kind]}{r.goal && <>, <Link href={`/goals/${r.goal.id}`} className="inline-block py-0.5 underline underline-offset-4">{r.kind === "entry" || r.kind === "goal" ? "open goal" : r.goal.title}</Link></>}</span></span>
                </li>
              ))}</ul>
            </div>
          ))}</div>}
      {records.length > MOST && <div className="p-3"><Button size="sm" variant="outline" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${records.length}`}</Button></div>}
      {children && <div className="border-t-2 border-ink p-3">{children}</div>}
    </section>
  );
}
