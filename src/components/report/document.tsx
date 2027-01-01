import { useRef, type ReactNode } from "react";
import { cityCaption, cityPlan } from "@/lib/city";
import { fmt } from "@/lib/dates";
import { countUnits } from "@/lib/habits";
import { num } from "@/lib/progress";
import type { Report, ReportNote, Source } from "@/lib/reports";
import { PLAN_YEAR, type ISODate } from "@/lib/types";
import { Stamp } from "../app/stamp";
import { YearWall } from "../year-wall";
import { City } from "./city";
import { Bars, Columns, peakText, SourceTag, spanText } from "./parts";
import { Barcode, Checker, Cross } from "./poster";
import { Crane } from "../logo";
import { useBuild } from "../use-build";

const VIEW = { angle: 0.6, pitch: 0.42, distance: 10, y: 0.08 };

/** The yearbook. The page shows it and "Save as PDF" prints exactly this. */
export function ReportDocument({ r, notes, today, days, name }: { r: Report; notes: ReportNote[]; today: ISODate; days: Map<ISODate, number>; name: string }) {
  const { period: p, stats: s } = r;
  const page = useRef<HTMLElement>(null);
  useBuild(page, r);
  const word = p.kind;
  const figures: [string, string, Source][] = [
    ["Things done", num(s.things), "Calculated"], ["Active days", num(s.activeDays), "Calculated"],
    ["Habit sessions", num(s.sessions), "Recorded"], ["Habit consistency", s.consistency === null ? "None due" : `${s.consistency}%`, "Calculated"],
    ["Habits tracked", num(r.habits.length), "Recorded"], ["Hours logged", num(s.hours), "Recorded"],
    ["Tasks finished", num(s.tasks), "Recorded"], ["Milestones finished", num(s.milestones), "Recorded"],
    ["Goals added", num(r.goalsAdded.length), "Recorded"], ["Goals completed", num(r.goalsCompleted.length), "Recorded"],
  ];
  const peak = peakText(r);
  const plan = cityPlan(days, p);
  return (
    <article ref={page} className="report grid grid-cols-[minmax(0,1fr)] gap-12 print:gap-8">
      <header className="poster relative overflow-hidden border-8 border-ink bg-main text-white">
        <div className="flex items-center justify-between gap-4 border-b-8 border-ink bg-ink px-4 py-2 sm:px-6"><div className="flex min-w-0 items-end gap-3"><Crane className="w-20 shrink-0" /><p className="min-w-0 leading-tight font-semibold break-words">{name ? `${name}: ` : ""}The year under construction</p></div><Cross className="shrink-0" /></div>
        <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] print:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="relative z-10 min-w-0 p-4 sm:p-6">
            <h2 className="display text-[clamp(4.5rem,21vw,11rem)] leading-[0.86] md:text-[clamp(5rem,10vw,10rem)] print:text-[8.5rem]">{p.label.split(" ").map((w) => <span key={w} className="block w-max">{w} </span>)}</h2>
            <p className="mt-5 flex w-fit flex-wrap items-center gap-3 bg-ink px-2 py-1 text-lg">{p.state === "so far" && <strong className="bg-accent px-2 text-ink">So far</strong>}<span>{spanText(p)}</span></p>
          </div>
          <figure className="relative flex min-w-0 flex-col justify-end overflow-clip border-ink max-md:border-t-8 md:border-l-8 print:border-t-0 print:border-l-8">
            <City still plan={plan} view={VIEW} ink="var(--coal)" lit="var(--chalk)" width={440} height={330} label={`A city of concrete towers. ${cityCaption(p)}`} className="drift block h-full min-h-64 w-full object-cover" />
            <figcaption className="relative bg-ink px-3 py-1.5 text-sm">{cityCaption(p)}</figcaption>
          </figure>
        </div>
        <Checker className="h-8 border-y-8 border-ink bg-paper text-ink [--cell:16px]" />
        <div className="bg-paper p-4 text-ink sm:p-6">{p.key === String(PLAN_YEAR) ? <YearWall days={days} today={today} className="w-full" /> : <Barcode days={days} p={p} />}</div>
      </header>

      <Chapter title="In figures">
        <dl className="grid grid-cols-2 border-t-4 border-l-4 border-ink bg-panel md:grid-cols-5 print:grid-cols-5">
          {figures.map(([label, value, source]) => (
            <div key={label} className="flex flex-col-reverse justify-end border-r-4 border-b-4 border-ink p-3 sm:p-4 print:p-2.5"><dt>{label}<SourceTag source={source} className="flex! mt-1 text-muted" /></dt><dd className="display mb-1 text-5xl print:text-4xl">{value}</dd></div>
          ))}
        </dl>
        <p className="mt-4 max-w-prose text-sm"><strong>Recorded</strong> figures count or add up what you entered. <strong>Calculated</strong> figures are worked out from those entries by a fixed rule. Things done adds up habit sessions, tasks, milestones, goals and progress entries. Deleted records aren&apos;t included.</p>
      </Chapter>

      <Chapter title={word === "year" ? "Month by month" : "Week by week"} source="Calculated">
        <Columns data={r.activity} bar="var(--mark)" label={`Things done in each ${word === "year" ? "month" : "week"}`} className="h-52 break-inside-avoid print:h-40" />
        <p className="mt-4 max-w-prose">{[peak, r.busiest && (r.busiest.ties === 1 ? `The busiest day was ${fmt(r.busiest.date, "EEEE d MMMM")}, with ${r.busiest.count} things done.` : `The most done in one day was ${r.busiest.count}, reached on ${r.busiest.ties} days.`)].filter(Boolean).join(" ")}</p>
      </Chapter>

      <Chapter title="Habits">
        {r.habits.length ? <table className="w-full text-left">
          <thead><tr className="border-b-2 border-ink align-bottom"><th scope="col" className="py-2 pr-3">Habit</th>{([["Sessions", "Recorded"], ["Consistency", "Calculated"], ["Longest streak", "Calculated"]] as const).map(([t, src]) => <th key={t} scope="col" className="py-2 pl-2 text-right text-sm sm:text-base">{t}<SourceTag source={src} className="mt-0.5 w-full justify-end font-normal text-muted max-sm:hidden print:flex!" /></th>)}</tr></thead>
          <tbody>{r.habits.map((h) => <tr key={h.habit.id} className="break-inside-avoid border-b border-line"><th scope="row" className="py-2 pr-3 break-words">{h.habit.name}</th><td className="data py-2 pl-2 text-right">{h.sessions}</td><td className="data py-2 pl-2 text-right">{h.consistency === null ? "None due" : `${h.consistency}%`}</td><td className="data py-2 pl-2 text-right">{h.streak > 1 ? countUnits(h.streak, h.kind) : "None yet"}</td></tr>)}</tbody>
        </table> : <p>No habits were tracked in this {word}.</p>}
        {r.habits.length > 0 && <p className="mt-3 flex flex-wrap gap-x-5 text-sm sm:hidden print:hidden"><span>Sessions: <SourceTag source="Recorded" /></span><span>Consistency and streaks: <SourceTag source="Calculated" /></span></p>}
        {r.habits.length > 0 && <p className="mt-3 text-sm">Streaks count only what happened inside this {word}, so a longer one may have started before it.</p>}
      </Chapter>

      <Chapter title="Goals">
        <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 print:grid-cols-2">
          <List title="Completed" source="Recorded" none={`No goal was completed in this ${word}.`} items={r.goalsCompleted.map((g) => [g.id, g.title, g.completed_on])} />
          <List title="Added" source="Recorded" none={`No goal was added in this ${word}.`} items={r.goalsAdded.map((g) => [g.id, g.title, null])} />
        </div>
        {r.moved.length > 0 && <div className="mt-8"><SubHead title="Progress made" source="Calculated" />
          <ul className="border-t-2 border-ink">{r.moved.map(({ goal, before, after }) => <li key={goal.id} className="flex break-inside-avoid justify-between gap-4 border-b border-line py-2"><span className="min-w-0 font-semibold break-words">{goal.title}</span><span className="data shrink-0 pt-0.5">{before === null ? "Up" : `${before}%`} to {after}%{goal.progress_type === "habits" && " consistent"}</span></li>)}</ul>
          <p className="mt-3 text-sm">Worked out against your plan as it is now, so later changes to a goal also change its past.</p></div>}
      </Chapter>

      <Chapter title="Milestones" source="Recorded">
        {r.milestones.length ? <ul className="gap-x-10 border-t-2 border-ink md:columns-2 print:columns-2">{r.milestones.map((m) => <Row key={m.id} text={m.title} date={m.completed_on} />)}</ul> : <p>No milestone was completed in this {word}.</p>}
      </Chapter>

      {r.categories.length > 0 && <Chapter title="Progress by category" source="Calculated">
        <Bars bar="var(--mark)" rows={r.categories.map((c) => ({ id: c.id, value: c.stats.things, shown: `${num(c.stats.things)} done`, label: <>{c.name}<span className="data block font-normal text-muted">{c.total ? `${c.done} of ${c.total} ${c.total === 1 ? "goal" : "goals"} complete as of today` : "Not tied to a goal"}</span></> }))} />
      </Chapter>}

      {r.awards.length > 0 && <Chapter title="Achievements" source="Recorded">
        <ul className="grid gap-5 md:grid-cols-2 print:grid-cols-2">{r.awards.map((a) => <li key={a.key} className="flex break-inside-avoid gap-4"><span className="size-20 shrink-0"><span className="on-scroll-turn block"><Stamp id={a.key} unlocked className="size-20" /></span></span><div className="min-w-0"><h4 className="text-lg font-bold break-words">{a.name}</h4><p className="data text-muted">Unlocked {fmt(a.date)}</p><p className="break-words">{a.evidence}</p></div></li>)}</ul>
      </Chapter>}

      {notes.length > 0 && <Chapter title="In your words" source="Recorded">
        <ul className="grid gap-6">{notes.map((n) => <li key={n.id} className="border-l-8 border-accent pl-4"><p className="data text-muted">{n.date}</p>{n.heading && <h4 className="font-bold">{n.heading}</h4>}<p className="max-w-prose break-words whitespace-pre-wrap">{n.body}</p></li>)}</ul>
      </Chapter>}

      {p.state === "so far" && <p className="border-t-4 border-ink pt-3 font-medium">Drawn up on {fmt(today, "d MMMM yyyy")}, before the {word} was over.</p>}
    </article>
  );
}

function Chapter({ title, source, children }: { title: string; source?: Source; children: ReactNode }) {
  return (
    <section className="min-w-0 border-t-8 border-ink">
      <div className="mb-4 flex break-after-avoid flex-wrap items-center justify-between gap-x-6 gap-y-2"><div className="overflow-clip"><h3 className="on-scroll-slab display -mt-px bg-ink px-3 pt-1 pb-2.5 text-4xl text-paper sm:text-5xl print:text-4xl">{title}</h3></div>{source && <SourceTag source={source} />}</div>
      {children}
    </section>
  );
}
const SubHead = ({ title, source }: { title: string; source: Source }) => <div className="mb-2 flex break-after-avoid flex-wrap items-baseline justify-between gap-x-4"><h4 className="text-lg font-bold">{title}</h4><SourceTag source={source} className="text-muted" /></div>;
const Row = ({ text, date }: { text: string; date: ISODate | null }) => <li className="flex break-inside-avoid justify-between gap-4 border-b border-line py-2"><span className="min-w-0 break-words">{text}</span>{date && <span className="data shrink-0 pt-0.5 text-muted">{fmt(date, "d MMM")}</span>}</li>;
function List({ title, source, items, none }: { title: string; source: Source; items: [string, string, ISODate | null][]; none: string }) {
  return <div className="min-w-0"><SubHead title={title} source={source} />{items.length ? <ul className="border-t-2 border-ink">{items.map(([id, text, date]) => <Row key={id} text={text} date={date} />)}</ul> : <p>{none}</p>}</div>;
}
