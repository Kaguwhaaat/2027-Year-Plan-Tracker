"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { fmt } from "@/lib/dates";
import { byMonth, findReflections, NO_REFLECTION_FILTERS, reflectionChoices, tidyReflectionFilters, type ReflectionFilters } from "@/lib/reflections";
import { useWorkspace } from "./app/workspace-provider";
import { Panes, type Pane } from "./panes";
import { ReflectionEntry, ReflectionForm } from "./reflection-entry";
import { Button, Empty, PageHeader } from "./ui";

const PAGE = 30;

export function Reflections() {
  const { ws } = useWorkspace();
  const asked = useSearchParams().get("goal");
  const goalId = ws.goals.some((g) => g.id === asked) ? asked : null; // a goal page links here with its goal chosen
  const [written, setWritten] = useState(0);
  const [picked, setPicked] = useState<ReflectionFilters>(NO_REFLECTION_FILTERS);
  const [limit, setLimit] = useState(PAGE);
  const f = useMemo(() => tidyReflectionFilters(ws.notes, picked), [ws.notes, picked]);
  const choices = useMemo(() => reflectionChoices(ws.notes), [ws.notes]);
  const found = useMemo(() => findReflections(ws, f), [ws, f]);
  const set = (p: Partial<ReflectionFilters>) => { setPicked({ ...f, ...p }); setLimit(PAGE); };
  const clear = () => set(NO_REFLECTION_FILTERS);
  const filtered = Boolean(f.search.trim() || f.prompt || f.goal || f.month);

  const panes: Pane[] = [
    { id: "write", label: "Write", body: <>
      <div className="blueprint border-2 border-ink p-4"><ReflectionForm key={`${written}${goalId}`} goalId={goalId} onDone={() => setWritten(written + 1)} /></div>
      <p className="mt-4">Your monthly reviews are kept with <Link href="/analytics?part=month" className="font-semibold underline underline-offset-4">each month&apos;s numbers</Link>.</p>
    </> },
    { id: "entries", label: "Your entries", count: ws.notes.length,
      top: ws.notes.length > 0 && <>
        <div role="search" aria-label="Find reflections" className="mb-2 grid gap-2 sm:grid-cols-3">
          <label className="sm:col-span-3"><span className="mb-1 block text-sm font-semibold">Search</span><input type="search" className="input" value={f.search} onChange={(e) => set({ search: e.target.value })} /></label>
          <Pick label="Question" value={f.prompt} onChange={(prompt) => set({ prompt })} options={[["", "All entries"], ...choices.prompts.map((p) => [p, p]), ...(choices.blank ? [["blank", "Notes without a question"]] : [])]} />
          <Pick label="Goal" value={f.goal} onChange={(goal) => set({ goal })} options={[["", "All goals"], ...ws.goals.filter((g) => choices.goals.has(g.id)).map((g) => [g.id, g.title]), ...(choices.goals.has(null) ? [["none", "No goal"]] : [])]} />
          <Pick label="Month" value={f.month} onChange={(month) => set({ month })} options={[["", "All months"], ...choices.months.map((m) => [m, fmt(`${m}-01`, "MMMM yyyy")])]} />
        </div>
        <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-3">
          <p aria-live="polite">{filtered ? `${found.length} of ${ws.notes.length} ${ws.notes.length === 1 ? "entry" : "entries"}` : `${found.length} ${found.length === 1 ? "entry" : "entries"}`}</p>
          {filtered && <Button size="sm" variant="outline" onClick={clear}>Clear filters</Button>}
        </div>
      </>,
      body: !ws.notes.length ? <Empty title="Nothing written yet">Your reflections are listed here, newest first. Notes you add on a goal&apos;s page appear here too.</Empty> : <>
        {!found.length && <Empty title="No entries match" action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>Try fewer words, or a different question, goal or month.</Empty>}
        {byMonth(found.slice(0, limit)).map((g) => (
          <section key={g.month} className="mb-8">
            <h3 className="display mb-3 border-b-4 border-ink pb-1.5 text-xl">{fmt(g.month, "MMMM yyyy")}</h3>
            <ul className="grid gap-3">{g.notes.map((n) => <ReflectionEntry key={n.id} note={n} showGoal />)}</ul>
          </section>
        ))}
        {found.length > limit && <Button variant="outline" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, found.length - limit)} more</Button>}
      </> },
  ];

  return (
    <>
      <PageHeader art="reflections" tone="accent" title="Reflections" intro="Write when it helps. Nothing is scored." />
      <Panes label="Reflections" panes={panes} className="grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 lg:grid one:grid-rows-[minmax(0,1fr)]" />
    </>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <label className="min-w-0">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <select className="input truncate" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
}
