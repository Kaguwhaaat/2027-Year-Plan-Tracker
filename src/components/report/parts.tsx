import type { ReactNode } from "react";
import { fmt } from "@/lib/dates";
import { countUnits } from "@/lib/habits";
import { num } from "@/lib/progress";
import type { HabitLine, Period, Report, Source } from "@/lib/reports";
import { cx } from "../ui";

/** Filled square: recorded. Half-filled: calculated. The word is always there too. */
export function SourceTag({ source, className }: { source: Source; className?: string }) {
  return (
    <span className={cx("data inline-flex items-center gap-1.5", className)}>
      <svg viewBox="0 0 10 10" className="size-2.5 shrink-0" aria-hidden><path d={source === "Recorded" ? "M0 0h10v10H0z" : "M0 10V0h10z"} fill="currentColor" /><path d="M.75.75h8.5v8.5H.75z" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>{source}
    </span>
  );
}

const MAX_BRICKS = 400;
/** A wall with one brick for each thing counted. Very large counts share bricks, and the caption says how many. */
export function BrickPile({ count, what, fill, animate, className }: { count: number; what: string; fill: string; animate?: boolean; className?: string }) {
  const per = Math.ceil(count / MAX_BRICKS);
  const n = Math.ceil(count / per);
  const cols = Math.min(28, Math.max(4, Math.ceil(Math.sqrt(n * 1.5))));
  const rows = Math.ceil(n / cols);
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${cols * 22 + 11} ${rows * 11}`} className="max-h-[34dvh] w-full" preserveAspectRatio="xMinYMax meet" aria-hidden>
        {Array.from({ length: n }, (_, i) => {
          const row = Math.floor(i / cols);
          return <rect key={i} x={(i % cols) * 22 + (row % 2) * 11 + 1} y={(rows - 1 - row) * 11 + 1} width={20} height={9} fill={fill} className={animate ? "lay" : undefined} style={animate ? { animationDelay: `${(i / n) * 1200}ms` } : undefined} />;
        })}
      </svg>
      <figcaption className="mt-2 text-sm">One brick for {per === 1 ? `each ${what}` : `every ${per} ${what === "thing done" ? "things done" : `${what}s`}`}.</figcaption>
    </figure>
  );
}

/** Upright bars that carry their own values, so they read the same on screen, on paper and aloud. */
export function Columns({ data, bar, label, className, tall }: { data: { label: string; value: number | null }[]; bar: string; label: string; className?: string; /** The story's version: concrete towers that go up one by one. */ tall?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value ?? 0));
  return (
    <ol aria-label={label} className={cx("flex items-end gap-1 sm:gap-2", className)}>
      {data.map((d, i) => (
        <li key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
          <span className="data text-[0.6875rem] sm:text-[0.8125rem]">{d.value ?? <span className="sr-only">Not yet</span>}</span>
          <span aria-hidden className="mt-1 block" style={{ height: d.value === null ? "12%" : `${(d.value / max) * 75}%`, }}><span className={cx("block h-full origin-bottom border-b-2 border-current", d.value === null && "hatch", tall ? Boolean(d.value) && "facade erect border-b-4" : "on-scroll-up")} style={{ animationDelay: `${i * (tall ? 114 : 50)}ms`, backgroundColor: d.value ? bar : undefined }} /></span>
          <span className="data mt-1.5 text-[0.6875rem] whitespace-nowrap sm:text-[0.8125rem]">{d.label}</span>
        </li>
      ))}
    </ol>
  );
}
export function Bars({ rows, bar, unit, tall }: { tall?: boolean; rows: { id: string; label: ReactNode; value: number; shown?: string }[]; bar: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-4">{rows.map((r, i) => (
      <li key={r.id} className="break-inside-avoid">
        <div className="flex items-baseline justify-between gap-4"><span className={cx("min-w-0 break-words", tall ? "text-xl font-bold sm:text-2xl" : "font-semibold")}>{r.label}</span><span className="data shrink-0">{r.shown ?? `${num(r.value)}${unit ? ` ${unit}` : ""}`}</span></div>
        <div aria-hidden className={cx("mt-1 border-current", tall ? "h-8 border-b-4" : "h-4 border-b-2")}><div className={cx("h-full", tall ? "cut" : "on-scroll-wipe")} style={{ animationDelay: tall ? `${i * 227}ms` : undefined, width: `${(r.value / max) * 100}%`, background: bar }} /></div>
      </li>
    ))}</ul>
  );
}

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const streakText = (h: HabitLine) => `${countUnits(h.streak, h.kind)} in a row`;
export const spanText = (p: Period) => p.from === p.to ? fmt(p.to, "d MMMM yyyy") : `${fmt(p.from, "d MMMM")} to ${fmt(p.to, "d MMMM yyyy")}`;
/** The busiest stretch, in words. Nothing is said when two are level. */
export function peakText(r: Report): string | null {
  const top = Math.max(...r.activity.map((a) => a.value ?? 0));
  const peaks = r.activity.filter((a) => a.value === top);
  if (top < 2 || peaks.length > 1) return null;
  const i = r.activity.indexOf(peaks[0]);
  return r.period.kind === "year" ? `${fmt(`${r.period.key}-${String(i + 1).padStart(2, "0")}-01`, "MMMM")} was the fullest month, with ${top}.` : `The week from ${peaks[0].label} was the fullest, with ${top}.`;
}
