"use client";

import { useEffect, useState, type ReactNode } from "react";
import { range } from "@/lib/dates";
import { num } from "@/lib/progress";
import type { Period } from "@/lib/reports";
import type { ISODate } from "@/lib/types";
import { cx } from "../ui";

/* The marks of a brutalist poster. Those that carry data say so; the rest are hidden from screen readers. */

/** One stripe a day, as wide as the day was full. Days with nothing, and days still to come, leave a gap. */
export function Barcode({ days, p, className }: { days: Map<ISODate, number>; p: Period; className?: string }) {
  const bars = range(p.from, p.end).reduce<{ x: number; w: number }[]>((out, d) => {
    const last = out.at(-1);
    out.push({ x: last ? last.x + Math.max(1, last.w) + 1 : 0, w: Math.min(8, days.get(d) ?? 0) });
    return out;
  }, []);
  const end = bars.at(-1)!;
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${end.x + Math.max(1, end.w)} 40`} preserveAspectRatio="none" className="block h-12 w-full sm:h-16" aria-hidden>{bars.map((b, i) => b.w > 0 && <rect key={i} x={b.x} width={b.w} height={40} fill="currentColor" />)}</svg>
      <figcaption className="data mt-1.5">One stripe a day. The wider it is, the more you did.</figcaption>
    </figure>
  );
}

export const Checker = ({ className }: { className?: string }) => <span aria-hidden className={cx("checker block", className)} />;

/** Printer's crosshair. */
export const Cross = ({ className }: { className?: string }) => <svg viewBox="0 0 24 24" aria-hidden className={cx("size-6", className)} fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 0v24M0 12h24" /><circle cx="12" cy="12" r="6" /></svg>;

const DOTS = Array.from({ length: 31 * 31 }, (_, i) => {
  const row = Math.floor(i / 31), x = (i % 31) * 7 + (row % 2) * 3.5 - 106, y = row * 7 - 105;
  return { x, y, r: 4.6 * (1 - Math.hypot(x, y) / 104) };
}).filter((d) => d.r > 0.4);
/** A sun printed in dots. */
export const Halftone = ({ className }: { className?: string }) => <svg viewBox="-105 -105 210 210" aria-hidden className={className}>{DOTS.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r.toFixed(2)} fill="currentColor" />)}</svg>;

/** A strip of the report's own figures, running along the edge. */
export function Ticker({ items, className }: { items: string[]; className?: string }) {
  const run = Array.from({ length: Math.ceil(16 / items.length) }, () => items).flat();
  return (
    <div aria-hidden className={cx("overflow-hidden whitespace-nowrap", className)}>
      <div className="loop flex w-max ticker">{[0, 1].map((half) => <span key={half} className="flex">{run.map((t, i) => <span key={i} className="display flex items-center gap-4 pr-4 text-xl sm:text-2xl">{t}<Checker className="size-4 [--cell:8px]" /></span>)}</span>)}</div>
    </div>
  );
}

/** Counts up in hard jumps, one on each half beat. Screen readers and still slides get the number at once. */
export function CountUp({ to }: { to: number }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (k >= 6) return;
    const t = setTimeout(() => setK(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 6 : k + 1), k ? 114 : 0);
    return () => clearTimeout(t);
  }, [k]);
  return <><span aria-hidden>{num(k >= 6 ? to : Math.round((to * k) / 6))}</span><span className="sr-only">{num(to)}</span></>;
}

/** A word or number with its own outline stacked up behind it. */
export function Echo({ children, text, copies = 3, className }: { children: ReactNode; text: string; copies?: number; className?: string }) {
  return (
    <div className={cx("display relative w-max max-w-full leading-[0.86]", className)}>
      {Array.from({ length: copies }, (_, i) => <span key={i} aria-hidden className="echo absolute inset-x-0 bottom-0" style={{ ["--up" as string]: `${-(i + 1) * 34}%`, animationDelay: `${(i + 1) * 114}ms` }}>{text}</span>)}
      <span className="slam relative block">{children}</span>
    </div>
  );
}
