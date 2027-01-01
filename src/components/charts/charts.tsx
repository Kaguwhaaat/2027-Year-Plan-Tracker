"use client";

import { useRef } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useBuild } from "../use-build";

export interface Point { label: string; value: number | null }
const tick = { fill: "var(--muted)", fontSize: 12, fontFamily: "var(--font-plex)" };
const tip = {
  contentStyle: { background: "var(--coal)", border: 0, borderRadius: 0, color: "var(--chalk)", padding: "6px 10px" },
  itemStyle: { color: "var(--chalk)" }, labelStyle: { fontWeight: 600 }, isAnimationActive: false,
};
interface Props { data: Point[]; name: string; unit?: string; kind?: "bar" | "line"; max?: number; height?: number; step?: boolean }

/** One measure over time. Every chart carries the same numbers as a table. */
export function TrendChart({ data, name, unit = "", kind = "bar", max, height = 210, step }: Props) {
  const ref = useRef<HTMLElement>(null);
  useBuild(ref, kind);
  const axes = [
    <CartesianGrid key="g" vertical={false} stroke="var(--shade)" />,
    <XAxis key="x" dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: "var(--ink)", strokeWidth: 2 }} minTickGap={18} />,
    <YAxis key="y" tick={tick} tickLine={false} axisLine={false} width={42} allowDecimals={false} domain={[0, max ?? "auto"]} tickFormatter={(v) => `${v}${unit === "%" ? "%" : ""}`} />,
  ];
  const format = (v: unknown) => [`${v}${unit === "%" ? "%" : unit && ` ${unit}`}`, name] as [string, string];
  const margin = { top: 8, right: 22, bottom: 0, left: 0 };
  return (
    <figure ref={ref}>
      <div style={{ height }} className="on-scroll-chart" aria-hidden>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 400, height }}>
          {kind === "bar" ? (
            <BarChart data={data} margin={margin} accessibilityLayer={false}>{axes}
              <Tooltip {...tip} cursor={{ fill: "var(--shade)" }} formatter={format} />
              <Bar dataKey="value" name={name} fill="var(--mark)" maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          ) : (
            <LineChart data={data} margin={margin} accessibilityLayer={false}>{axes}
              <Tooltip {...tip} cursor={{ stroke: "var(--ink)" }} formatter={format} />
              <Line dataKey="value" name={name} type={step ? "stepAfter" : "linear"} stroke="var(--mark)" strokeWidth={2.5} dot={data.length < 16 ? { r: 4, fill: "var(--mark)", strokeWidth: 0 } : false} activeDot={{ r: 6 }} connectNulls isAnimationActive={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
      <figcaption>
        <details className="mt-2">
          <summary className="inline-block text-sm font-medium underline underline-offset-4">Show as table</summary>
          <table className="data mt-2 w-full border-t-2 border-ink">
            <caption className="sr-only">{name}</caption>
            <tbody>{data.map((d, i) => <tr key={i} className="border-b border-line"><th scope="row" className="py-1 text-left font-normal">{d.label}</th><td className="text-right">{d.value === null ? "No data" : `${d.value}${unit === "%" ? "%" : unit && ` ${unit}`}`}</td></tr>)}</tbody>
          </table>
        </details>
      </figcaption>
    </figure>
  );
}
