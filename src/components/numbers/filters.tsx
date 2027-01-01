"use client";

import { useState } from "react";
import { fmt } from "@/lib/dates";
import { NO_FILTERS, scopeTo, tidyFilters, type NumberFilters, type RangeKey } from "@/lib/numbers";
import { PROGRESS_LABEL } from "@/lib/progress";
import { PLAN_YEAR, type ISODate, type Workspace } from "@/lib/types";
import { Button, cx } from "../ui";

function Pick({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; className?: string }) {
  return (
    <label className={cx("min-w-0", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <select className={cx("input truncate", value && "font-semibold")} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function Filters({ ws, f, span, today, onChange }: { ws: Workspace; f: NumberFilters; span: { from: ISODate; to: ISODate }; today: ISODate; onChange: (f: NumberFilters) => void }) {
  const set = (p: Partial<NumberFilters>) => onChange(tidyFilters(ws, { ...f, ...p }));
  const goals = scopeTo(ws, { category: f.category, type: f.type }).goals;
  const habits = scopeTo(ws, { category: f.category, type: f.type, goal: f.goal }).habits;
  const ranges: [RangeKey, string][] = [["4", "Last 4 weeks"], ["12", "Last 12 weeks"], ["26", "Last 26 weeks"], ...(today >= `${PLAN_YEAR}-01-01` ? [["year", `All of ${PLAN_YEAR}`] as [RangeKey, string]] : []), ["custom", "Choose dates"]];
  const [open, setOpen] = useState(false);
  const used = f.category || f.goal || f.habit || f.type || f.range !== NO_FILTERS.range;
  return (
    <section aria-label="Filters" className="mb-4 border-2 border-ink bg-panel p-3">
      <div className={cx("mb-3 grid grid-cols-2 gap-3 lg:grid-cols-5", !open && "max-lg:hidden")}>
        <Pick label="Date range" className="max-lg:col-span-2" value={ranges.some(([k]) => k === f.range) ? f.range : "12"} options={ranges}
          onChange={(range) => set(range === "custom" ? { range, from: span.from, to: span.to } : { range: range as RangeKey, from: "", to: "" })} />
        <Pick label="Category" value={f.category} onChange={(category) => set({ category })} options={[["", "All categories"], ...ws.categories.map((c): [string, string] => [c.id, c.name]), ["none", "No category"]]} />
        <Pick label="Goal" value={f.goal} onChange={(goal) => set({ goal })} options={[["", "All goals"], ...goals.map((g): [string, string] => [g.id, g.title])]} />
        <Pick label="Habit" value={f.habit} onChange={(habit) => set({ habit })} options={[["", "All habits"], ...habits.map((h): [string, string] => [h.id, h.name])]} />
        <Pick label="Progress type" value={f.type} onChange={(type) => set({ type: type as NumberFilters["type"] })} options={[["", "All types"], ...Object.entries(PROGRESS_LABEL)]} />
        {f.range === "custom" && (["from", "to"] as const).map((k) => (
          <label key={k}><span className="mb-1 block text-sm font-semibold">{k === "from" ? "From" : "To"}</span>
            <input type="date" className="input" max={today} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-x-6 gap-y-2">
        <p aria-live="polite">Showing <strong>{fmt(span.from)}</strong> to <strong>{fmt(span.to)}</strong>.{f.goal && " A goal includes its sub-goals."}</p>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" className="lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide filters" : "Filters"}</Button>
          {used && <Button size="sm" variant="outline" onClick={() => onChange(NO_FILTERS)}>Clear filters</Button>}
        </div>
      </div>
    </section>
  );
}
