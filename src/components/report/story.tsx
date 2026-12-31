"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { fmt } from "@/lib/dates";
import { countUnits } from "@/lib/habits";
import { num } from "@/lib/progress";
import { storySlides, type Report, type ReportNote, type SlideKey, type Source } from "@/lib/reports";
import { PLAN_YEAR, type ISODate } from "@/lib/types";
import { Stamp } from "../app/stamp";
import { Button, cx, IconButton } from "../ui";
import { YearWall } from "../year-wall";
import { Bars, BrickPile, Columns, peakText, plural, SourceTag, spanText } from "./parts";

const SECONDS = 7;
/** Colours follow the running order, so two neighbours never match. `bar` stands out on its own ground. */
const TONES = [
  { ground: "bg-red text-white", bar: "#F2EBDD" }, { ground: "bg-ink text-paper", bar: "#E9B83F" },
  { ground: "bg-yellow text-ink", bar: "#D52B26" }, { ground: "bg-paper text-ink", bar: "#D52B26" },
];
interface Props { r: Report; notes: ReportNote[]; days: Map<ISODate, number>; today: ISODate; name: string; onClose: () => void; onSave: () => void }

export function Story({ r, notes, days, today, name, onClose, onSave }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const slides = storySlides(r, notes.length);
  const [i, setI] = useState(0);
  // Moves on by itself, unless the reader has asked their device for less motion.
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const key = slides[i];
  const last = i === slides.length - 1;
  const running = playing && !last && key !== "words"; // reading your own words takes as long as it takes
  const go = (n: number) => setI((now) => Math.max(0, Math.min(slides.length - 1, now + n)));

  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>("[data-next]")?.focus();
    const page = document.documentElement.style;
    page.overflow = "hidden"; // the page behind stays put
    return () => { page.overflow = ""; d?.close(); };
  }, []);
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setI((n) => n + 1), SECONDS * 1000);
    return () => clearTimeout(t);
  }, [i, running]);

  const tone = TONES[i % TONES.length];
  return (
    <dialog ref={ref} aria-label={`${r.period.label} story`} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
      onPointerDown={(e) => { start.current = e.pointerType === "mouse" ? null : e.clientX; }}
      onPointerUp={(e) => { const d = start.current === null ? 0 : e.clientX - start.current; start.current = null; if (Math.abs(d) > 60) go(d < 0 ? 1 : -1); }}
      className={cx("m-0 h-dvh max-h-none w-screen max-w-none touch-pan-y flex-col overflow-hidden p-0 transition-colors open:flex", tone.ground, i % TONES.length === 1 && "on-ink")}>
      <div className="mx-auto w-full max-w-5xl px-4 pt-3 sm:px-8">
        <div className="flex gap-1" aria-hidden>{slides.map((s, n) => (
          <span key={s} className="h-1.5 flex-1 border border-current"><span key={`${i}${running}`} className={cx("block h-full origin-left bg-current", n > i && "scale-x-0", n === i && running && "story-fill")} style={n === i && running ? { animationDuration: `${SECONDS}s` } : undefined} /></span>
        ))}</div>
        <div className="mt-2 flex items-center justify-between">
          <p className="data">{r.period.label}{r.period.state === "so far" && ", so far"}</p>
          <div className="flex">
            {!last && <IconButton label={playing ? "Pause" : "Play"} className="hover:border-current" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</IconButton>}
            <IconButton label="Close story" className="hover:border-current" onClick={onClose}><X /></IconButton>
          </div>
        </div>
      </div>
      <div key={key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} aria-live={running ? "off" : "polite"} className="rise mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-8">
        <div className="my-auto">
          <Slide k={key} bar={tone.bar} {...{ r, notes, days, today, name }} />
          {last && <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="yellow" onClick={onSave}>Save as PDF</Button>
            <Button variant="ink" onClick={() => setI(0)}>Play again</Button>
          </div>}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-5xl justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
        <button type="button" disabled={i === 0} onClick={() => go(-1)} className="flex min-h-12 items-center gap-2 border-2 border-current px-4 font-semibold disabled:invisible"><ArrowLeft className="size-5" />Back</button>
        <button type="button" data-next onClick={() => (last ? onClose() : go(1))} className="flex min-h-12 items-center gap-2 border-2 border-current px-4 font-semibold">{last ? "See the full report" : <>Next<ArrowRight className="size-5" /></>}</button>
      </div>
    </dialog>
  );
}

const Big = ({ children }: { children: ReactNode }) => <p className="display text-[clamp(5rem,22vw,13rem)] break-words">{children}</p>;
const Title = ({ children, source }: { children: ReactNode; source?: Source }) => <div className="mb-6"><h2 className="display text-[clamp(2.5rem,9vw,5.5rem)] break-words">{children}</h2>{source && <SourceTag source={source} className="mt-3" />}</div>;
const Say = ({ children }: { children: ReactNode }) => <p className="mt-3 max-w-2xl text-xl font-medium break-words sm:text-2xl">{children}</p>;

function Slide({ k, r, notes, days, today, name, bar }: { k: SlideKey; bar: string } & Omit<Props, "onClose" | "onSave">) {
  const { stats: s, period: p } = r;
  const word = p.kind;
  const rest = (n: number, max: number) => n > max && <p className="mt-3 font-medium">And {n - max} more in the full report.</p>;
  switch (k) {
    case "cover": return <>
      <p className="text-xl font-semibold sm:text-2xl">{name ? `${name}, here's what you built in` : "Here's what you built in"}</p>
      <h2 className="display mt-3 text-[clamp(4.5rem,19vw,12rem)] break-words">{p.label}</h2>
      <Say>{p.state === "so far" ? `So far: ${spanText(p)}.` : `The whole ${word}, from the first day to the last.`}</Say>
      {p.key === String(PLAN_YEAR) && <YearWall days={days} today={today} tone="red" className="mt-8 w-full max-w-2xl" />}
    </>;
    case "things": return <>
      <Big>{num(s.things)}</Big><Say>{s.things === 1 ? "thing" : "things"} done, on {plural(s.activeDays, "day")}.</Say><SourceTag source="Calculated" className="mt-3" />
      <BrickPile count={s.things} what="thing done" fill={bar} animate className="mt-8 max-w-2xl" />
    </>;
    case "activity": return <>
      <Title source="Calculated">How it stacked up</Title>
      <Columns data={r.activity} bar={bar} label={`Things done in each ${word === "year" ? "month" : "week"}`} className="h-[38dvh]" />{peakText(r) && <Say>{peakText(r)}</Say>}
    </>;
    case "habits": { const top = r.habits.filter((h) => h.sessions > 0); return <>
      <Title source="Recorded">{top.length > 1 ? "Your top habits" : "Your habit"}</Title>
      <ol className="grid gap-3">{top.slice(0, 5).map((h, n) => (
        <li key={h.habit.id} className="flex items-baseline gap-4 border-b-2 border-current pb-2"><span aria-hidden className="display w-10 shrink-0 text-4xl sm:text-5xl">{n + 1}</span><span className="min-w-0 flex-1 text-xl font-bold break-words sm:text-2xl">{h.habit.name}</span><span className="data shrink-0">{countUnits(h.sessions, "day")}</span></li>
      ))}</ol>{rest(top.length, 5)}
    </>; }
    case "streak": { const [best, other] = r.streaks; return <>
      <Say>Your longest streak</Say><Big>{best.streak}</Big>
      <Say>{best.kind === "week" ? "weeks" : "sessions"} in a row: <strong>{best.habit.name}</strong></Say><SourceTag source="Calculated" className="mt-3" />
      <BrickPile count={best.streak} what={best.kind === "week" ? "week" : "session"} fill={bar} animate className="mt-8 max-w-xl" />
      {other && <p className="mt-4 text-lg">Longest by the week: <strong>{other.habit.name}</strong>, {countUnits(other.streak, "week")} in a row.</p>}
    </>; }
    case "busiest": return r.busiest && <>
      <Say>{r.busiest.ties === 1 ? "Your busiest day" : "The most you did in one day"}</Say>
      <h2 className="display mt-3 text-[clamp(3.5rem,14vw,9rem)] break-words">{r.busiest.ties === 1 ? fmt(r.busiest.date, "EEEE d MMMM") : plural(r.busiest.count, "thing")}</h2>
      <Say>{r.busiest.ties === 1 ? `${plural(r.busiest.count, "thing")} done in one day.` : `You reached it on ${r.busiest.ties} days, first on ${fmt(r.busiest.date, "d MMMM")}.`}</Say><SourceTag source="Calculated" className="mt-3" />
    </>;
    case "finished": { const all = [...r.goalsCompleted.map((g) => ({ id: g.id, title: g.title, kind: "Goal" })), ...r.milestones.map((m) => ({ id: m.id, title: m.title, kind: m.kind === "project" ? "Project" : "Milestone" }))]; return <>
      <Title source="Recorded">{all.length} finished for good</Title>
      <ul>{all.slice(0, 6).map((x) => <li key={x.id} className="flex items-baseline justify-between gap-4 border-b-2 border-current py-2.5"><span className="min-w-0 text-xl font-bold break-words">{x.title}</span><span className="data shrink-0">{x.kind}</span></li>)}</ul>{rest(all.length, 6)}
    </>; }
    case "categories": return <><Title source="Calculated">Where the work went</Title><Bars bar={bar} unit="done" rows={r.categories.slice(0, 5).map((c) => ({ id: c.id, label: c.name, value: c.stats.things }))} />{rest(r.categories.length, 5)}</>;
    case "hours": return <><Big>{num(s.hours)}</Big><Say>{s.hours === 1 ? "hour" : "hours"} logged towards your goals.</Say><SourceTag source="Recorded" className="mt-3" /></>;
    case "moved": return <>
      <Title source="Calculated">Goals that moved</Title>
      <ul>{r.moved.slice(0, 5).map(({ goal, before, after }) => <li key={goal.id} className="flex items-baseline justify-between gap-4 border-b-2 border-current py-2.5"><span className="min-w-0 text-xl font-bold break-words">{goal.title}</span><span className="data shrink-0">{before === null ? "Up" : `${before}%`} to {after}%{goal.progress_type === "habits" && " consistent"}</span></li>)}</ul>{rest(r.moved.length, 5)}
    </>;
    case "awards": return <><Title source="Recorded">{r.awards.length === 1 ? "Achievement unlocked" : "Achievements unlocked"}</Title>
      <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3">{r.awards.map((a) => <li key={a.key}><span className="inline-block bg-paper p-2"><Stamp id={a.key} unlocked className="size-24 sm:size-32" /></span><p className="mt-2 text-lg font-bold">{a.name}</p><p className="data">{fmt(a.date, "d MMM")}</p></li>)}</ul></>;
    case "words": return <><Title source="Recorded">In your words</Title>
      <ul className="grid gap-6">{notes.map((n) => <li key={n.id} className="border-l-8 border-current pl-4"><p className="data">{n.date}</p>{n.heading && <p className="font-bold">{n.heading}</p>}<p className="max-w-prose text-lg break-words whitespace-pre-wrap">{n.body}</p></li>)}</ul></>;
    case "summary": {
      const lines: [string, string, Source][] = [
        ["Things done", num(s.things), "Calculated"], ["Active days", num(s.activeDays), "Calculated"], ["Habit sessions", num(s.sessions), "Recorded"],
        ...(s.consistency === null ? [] : [["Habit consistency", `${s.consistency}%`, "Calculated"] as [string, string, Source]]),
        ["Milestones finished", num(s.milestones), "Recorded"], ["Goals completed", num(r.goalsCompleted.length), "Recorded"],
      ];
      return <><Title>{p.label}{p.state === "so far" && ", so far"}</Title>
        <dl className="grid grid-cols-2 border-t-2 border-l-2 border-current sm:grid-cols-3">{lines.map(([l, v, src]) => <div key={l} className="flex flex-col-reverse justify-end border-r-2 border-b-2 border-current p-3 sm:p-4"><dt className="font-medium">{l}<SourceTag source={src} className="flex! mt-0.5" /></dt><dd className="display text-4xl sm:text-6xl">{v}</dd></div>)}</dl></>;
    }
  }
}
