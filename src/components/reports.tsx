"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { FileDown, Play } from "lucide-react";
import { activityByDay } from "@/lib/achievements";
import { recordedYears } from "@/lib/numbers";
import { buildReport, defaultYear, periodOf, readPeriod, reportNotes } from "@/lib/reports";
import { useWorkspace } from "./app/workspace-provider";
import { MonthNav } from "./month-grid";
import { Fit } from "./panes";
import { ReportDocument } from "./report/document";
import { Story } from "./report/story";
import { Button, ButtonLink, CheckBox, Empty, PageHeader, Switcher } from "./ui";

/** Opens the browser's own print window. The page title becomes the suggested file name. */
function savePdf(name: string) {
  const before = document.title;
  document.title = name;
  window.addEventListener("afterprint", () => { document.title = before; }, { once: true });
  window.print();
}

export function Reports() {
  const { ws, today } = useWorkspace();
  const path = usePathname();
  const key = readPeriod(useSearchParams().get("period"), today);
  const p = useMemo(() => periodOf(key, today), [key, today]);
  const show = (k: string) => window.history.replaceState(null, "", `${path}?period=${k}`);
  const r = useMemo(() => buildReport(ws, p, today), [ws, p, today]);
  const days = useMemo(() => activityByDay(ws), [ws]);
  const choices = useMemo(() => reportNotes(ws, p), [ws, p]);
  const [ticked, setTicked] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const notes = choices.filter((n) => ticked.includes(n.id));
  const years = [...new Set([...recordedYears(ws, today).map(String), ...(p.kind === "year" ? [p.key] : [])])].sort();
  const name = ws.profile.display_name;
  const file = `${p.label}${p.state === "so far" ? " so far" : ""} - The Year Under Construction`;
  const has = p.state !== "future" && !r.empty;
  const flip = (id: string, on: boolean) => setTicked((now) => (on ? [...now, id] : now.filter((x) => x !== id)));

  return (
    <>
      <div className="print:hidden">
        <PageHeader art="reports" title="Reports" intro="A month or the year, as a story or a PDF." />
      </div>
      <Fit plain label={`${p.label} report`} top={
        <div className="print:hidden">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <Switcher label="Report length" value={p.kind} onChange={(k) => show(k === "month" ? (p.key === today.slice(0, 4) ? today.slice(0, 7) : `${p.key}-01`) : years.includes(p.key.slice(0, 4)) ? p.key.slice(0, 4) : defaultYear(ws, today))} options={[{ value: "month", label: "Monthly" }, { value: "year", label: "Yearly" }]} />
              {p.kind === "month" ? <MonthNav month={p.from} today={today} onChange={(m) => show(m.slice(0, 7))} />
                : years.length > 1 ? <Switcher label="Year" value={p.key} onChange={show} options={years.map((y) => ({ value: y, label: y }))} /> : <strong>{p.key}</strong>}
            </div>
            {has && <div className="flex flex-wrap gap-3">
              <Button onClick={() => setPlaying(true)}><Play className="size-5" />Play story</Button>
              <Button variant="outline" onClick={() => savePdf(file)}><FileDown className="size-5" />Save as PDF</Button>
            </div>}
          </div>
          {has && choices.length > 0 && (
            <details className="panel mb-4">
              <summary className="px-4 py-2 font-semibold">Choose reflections to include <span className="data ml-2 font-normal">{notes.length} of {choices.length} included</span></summary>
              <p className="px-4">Nothing you wrote is added until you tick it. Your ticks last until you leave this page.</p>
              <ul className="mt-3 max-h-[min(24rem,40dvh)] overflow-y-auto border-t-2 border-ink">{choices.map((n) => (
                <li key={n.id} className="flex items-start gap-3 border-b border-line p-3">
                  <CheckBox checked={ticked.includes(n.id)} onChange={(on) => flip(n.id, on)} label={`Include ${n.heading || "note"} from ${n.date}`} />
                  <div className="min-w-0"><p className="data text-muted">{n.date}</p>{n.heading && <p className="font-semibold">{n.heading}</p>}<p className="line-clamp-2 break-words">{n.body}</p></div>
                </li>
              ))}</ul>
            </details>
          )}
        </div>}>
        {has && <div aria-hidden className="reading-track fixed inset-x-0 top-0 z-40 h-1.5 one:sticky one:-top-2 one:-mx-2 one:-mb-1.5 print:hidden"><div className="reading h-full bg-accent" /></div>}
        {p.state === "future" ? <Empty title={`${p.label} hasn't started`}>Its report opens on the first day and fills in as you go.</Empty>
          : r.empty ? <Empty title={`Nothing recorded in ${p.label}`} action={<ButtonLink href="/tracker">Open Daily Tracker</ButtonLink>}>Finish a task, tick off a habit or log some progress, and the report builds itself. You can also look at another month or year.</Empty>
            : <ReportDocument {...{ r, notes, today, days, name }} />}
      </Fit>
      {playing && has && <Story {...{ r, notes, days, name }} onClose={() => setPlaying(false)} onSave={() => { setPlaying(false); setTimeout(() => savePdf(file), 100); }} />}
    </>
  );
}
