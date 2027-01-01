"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { cityCaption, cityPlan, type Tower } from "@/lib/city";
import { fmt } from "@/lib/dates";
import { countUnits } from "@/lib/habits";
import { num } from "@/lib/progress";
import { storySlides, type Report, type ReportNote, type SlideKey, type Source } from "@/lib/reports";
import { riff, SLIDE_SECONDS } from "@/lib/score";
import type { ISODate } from "@/lib/types";
import { Stamp } from "../app/stamp";
import { Button, cx, IconButton } from "../ui";
import { City, type View } from "./city";
import { Soundtrack } from "./music";
import { Bars, BrickPile, Columns, peakText, plural, SourceTag, spanText } from "./parts";
import { Barcode, Checker, CountUp, Cross, Echo, Halftone, Ticker } from "./poster";

/** Colours follow the running order, so two neighbours never match. `bar` stands out on its own ground; `ink` and `lit` print the city. */
const TONES = [
  { ground: "bg-main text-white", bar: "var(--chalk)", ink: "var(--coal)", lit: "var(--chalk)" }, { ground: "bg-ink text-paper", bar: "var(--accent)", ink: "var(--main)", lit: "var(--chalk)" },
  { ground: "bg-accent text-ink", bar: "var(--main)", ink: "var(--coal)", lit: "var(--chalk)" }, { ground: "bg-paper text-ink", bar: "var(--main)", ink: "var(--coal)", lit: "var(--main)" },
];
type Tone = (typeof TONES)[number];
const VIEWS = {
  cover: { angle: 0.45, pitch: 0.34, distance: 11, x: 0.12, y: 0.2 }, things: { angle: 2.2, pitch: 0.55, distance: 12, x: 0.12, y: 0.12 }, summary: { angle: 0.8, pitch: 0.95, distance: 12 },
} satisfies Record<string, View>;
const SOUND_KEY = "story-sound";
const BEAT = 227; // half a beat, in milliseconds: the gap between things landing
const land = (i: number): CSSProperties => ({ animationDelay: `${i * BEAT}ms` });

interface Props { r: Report; notes: ReportNote[]; days: Map<ISODate, number>; name: string; onClose: () => void; onSave: () => void }

export function Story({ r, notes, days, name, onClose, onSave }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const track = useRef<Soundtrack | null>(null);
  const start = useRef<number | null>(null);
  const slides = storySlides(r, notes.length);
  const plan = useMemo(() => cityPlan(days, r.period), [days, r.period]);
  const tune = useMemo(() => riff(r.activity.map((a) => a.value)), [r.activity]);
  const [i, setI] = useState(0);
  // Moves and plays by itself, unless the reader has asked their device for less motion.
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== "off");
  const key = slides[i];
  const last = i === slides.length - 1;
  const running = playing && !last && key !== "words"; // reading your own words takes as long as it takes
  const go = (n: number) => setI((now) => Math.max(0, Math.min(slides.length - 1, now + n)));
  const toggleSound = () => { localStorage.setItem(SOUND_KEY, sound ? "off" : "on"); setSound(!sound); };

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
    const t = setTimeout(() => setI((n) => n + 1), SLIDE_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [i, running]);
  useEffect(() => {
    const music = (track.current = new Soundtrack(tune));
    return () => music.close();
  }, [tune]);
  useEffect(() => {
    if (sound && playing) track.current?.cut(key, !running);
    else track.current?.hush();
  }, [key, running, playing, sound, tune]);
  useEffect(() => {
    const away = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, []);

  const tone = TONES[i % TONES.length];
  const { stats: s, period: p } = r;
  const facts = [p.label, plural(s.things, "thing") + " done", plural(s.activeDays, "active day"), ...(s.sessions ? [plural(s.sessions, "habit session")] : []), ...(s.milestones ? [plural(s.milestones, "milestone")] : [])];
  return (
    <dialog ref={ref} aria-label={`${p.label} story`} data-paused={playing ? undefined : ""} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); if (e.key.toLowerCase() === "m" && !e.ctrlKey && !e.metaKey) toggleSound(); }}
      onPointerDown={(e) => { start.current = e.pointerType === "mouse" ? null : e.clientX; }}
      onPointerUp={(e) => { const d = start.current === null ? 0 : e.clientX - start.current; start.current = null; if (Math.abs(d) > 60) go(d < 0 ? 1 : -1); }}
      className={cx("poster m-0 h-dvh max-h-none w-screen max-w-none touch-pan-y flex-col overflow-hidden p-0 open:flex", tone.ground, i % TONES.length === 1 && "on-ink")}>
      <div className="relative z-10 border-b-4 border-current px-4 pt-3 pb-1 sm:px-6">
        <div className="flex gap-1" aria-hidden>{slides.map((x, n) => (
          <span key={x} className="h-2.5 flex-1 border-2 border-current"><span key={`${i}${running}`} className={cx("block h-full origin-left bg-current", n > i && "scale-x-0", n === i && running && "story-fill")} style={n === i && running ? { animationDuration: `${SLIDE_SECONDS}s` } : undefined} /></span>
        ))}</div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="data font-semibold">{p.label}{p.state === "so far" && ", so far"}</p>
          <div className="flex">
            <IconButton label={sound ? "Mute music" : "Play music"} className="hover:border-current" onClick={toggleSound}>{sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}</IconButton>
            {(!last || sound) && <IconButton label={playing ? "Pause" : "Play"} className="hover:border-current" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</IconButton>}
            <IconButton label="Close story" className="hover:border-current" onClick={onClose}><X /></IconButton>
          </div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div aria-hidden className="hidden w-20 shrink-0 flex-col items-center justify-between gap-4 overflow-hidden border-r-4 border-current py-5 md:flex">
          <Checker className="h-20 w-10 shrink-0 [--cell:20px]" />
          <span className="display text-6xl whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{p.label}</span>
          <Cross className="size-9 shrink-0" />
        </div>
        <div key={key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} aria-live={running ? "off" : "polite"} className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <Slide k={key} {...{ r, notes, days, name, tone, plan }} moving={playing} />
          {last && <div className="relative flex flex-wrap gap-3 px-5 pb-6 sm:px-10">
            <Button variant="accent" onClick={onSave}>Save as PDF</Button>
            <Button variant="ink" onClick={() => setI(0)}>Play again</Button>
          </div>}
        </div>
      </div>
      <Ticker items={facts} className="relative z-10 border-y-4 border-current py-1.5" />
      <div className="relative z-10 flex justify-between px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <button type="button" disabled={i === 0} onClick={() => go(-1)} className="flex min-h-12 items-center gap-2 border-4 border-current px-4 font-bold disabled:invisible"><ArrowLeft className="size-5" />Back</button>
        <button type="button" data-next onClick={() => (last ? onClose() : go(1))} className="flex min-h-12 items-center gap-2 border-4 border-current px-4 font-bold">{last ? "See the full report" : <>Next<ArrowRight className="size-5" /></>}</button>
      </div>
      <div aria-hidden className="grain loop pointer-events-none absolute -inset-24 z-20" />
    </dialog>
  );
}

const Title = ({ children, source }: { children: ReactNode; source?: Source }) => <div className="mb-6"><h2 className="display slam origin-left text-[clamp(3.25rem,13vw,min(9rem,15dvh))] leading-[0.88] break-words">{children}</h2>{source && <SourceTag source={source} className="mt-3" />}</div>;
const Say = ({ children, i = 2 }: { children: ReactNode; i?: number }) => <p className="cut mt-4 max-w-2xl text-xl font-bold break-words sm:text-3xl" style={land(i)}>{children}</p>;
/** Small print that sits on top of a picture keeps a solid ground of its own. */
const Tag = ({ children }: { children: ReactNode }) => <p className="w-fit bg-ink px-2 py-1 font-semibold text-paper">{children}</p>;
const Body = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx("relative my-auto px-5 py-6 sm:px-10", className)}>{children}</div>;
const Row = ({ i, children, lead }: { i: number; children: ReactNode; lead?: ReactNode }) => <li className="drop flex items-baseline gap-4 border-b-4 border-current py-2" style={land(i + 1)}>{lead}{children}</li>;
const Sun = ({ className }: { className: string }) => <div aria-hidden className="absolute inset-0 overflow-hidden"><Halftone className={cx("loop spin absolute max-w-none", className)} /></div>;
const BIG = "text-[clamp(7rem,34vw,min(20rem,42dvh))]";

function Slide({ k, r, notes, days, name, tone, plan, moving }: { k: SlideKey; tone: Tone; plan: Tower[]; moving: boolean } & Omit<Props, "onClose" | "onSave">) {
  const { stats: s, period: p } = r;
  const word = p.kind;
  const rest = (n: number, max: number) => n > max && <p className="mt-4 font-bold">And {n - max} more in the full report.</p>;
  const city = (view: View, className: string) => <City plan={plan} view={view} ink={tone.ink} lit={tone.lit} moving={moving} label={`A city of concrete towers. ${cityCaption(p)}`} className={cx("absolute", className)} />;
  switch (k) {
    case "cover": return <div className="relative flex min-h-full flex-col justify-between gap-6 px-5 py-6 sm:px-10">
      {city(VIEWS.cover, "inset-0 size-full object-cover")}
      <div className="relative">
        <Tag>{name ? `${name}, here's what you built in` : "Here's what you built in"}</Tag>
        <h2 className="display mt-3 text-[clamp(4rem,23vw,min(17rem,28dvh))] leading-[0.86]">{p.label.split(" ").map((w, n) => <span key={w} className="slam block w-max origin-left" style={land(n * 2)}>{w} </span>)}</h2>
      </div>
      <div className="relative grid gap-1"><Tag>{p.state === "so far" ? `So far: ${spanText(p)}.` : `The whole ${word}, from the first day to the last.`}</Tag><Tag>{cityCaption(p)}</Tag></div>
    </div>;
    case "things": return <>
      {city(VIEWS.things, "right-0 bottom-0 h-[62%] w-full object-cover object-right md:h-full md:w-[62%]")}
      <Body className="max-md:mt-0 md:mr-auto"><Echo text={num(s.things)} className={cx(BIG, "mt-[0.5em]")}><CountUp to={s.things} /></Echo>
        <div className="mt-5 grid gap-1"><Tag>{s.things === 1 ? "thing" : "things"} done, on {plural(s.activeDays, "day")}</Tag><div className="w-fit bg-ink px-2 py-1 text-paper"><SourceTag source="Calculated" /></div></div></Body>
    </>;
    case "activity": return <Body className="w-full">
      <Title source="Calculated">How it stacked up</Title>
      <Columns tall data={r.activity} bar={tone.bar} label={`Things done in each ${word === "year" ? "month" : "week"}`} className="h-[36dvh]" />{peakText(r) && <Say i={6}>{peakText(r)}</Say>}
    </Body>;
    case "habits": { const top = r.habits.filter((h) => h.sessions > 0); return <Body className="w-full">
      <Title source="Recorded">{top.length > 1 ? "Your top habits" : "Your habit"}</Title>
      <ol>{top.slice(0, 5).map((h, n) => <Row key={h.habit.id} i={n} lead={<span aria-hidden className="display w-10 shrink-0 text-5xl sm:w-14 sm:text-6xl">{n + 1}</span>}><span className="min-w-0 flex-1 text-xl font-bold break-words sm:text-3xl">{h.habit.name}</span><span className="data shrink-0 font-semibold">{countUnits(h.sessions, "day")}</span></Row>)}</ol>{rest(top.length, 5)}
    </Body>; }
    case "streak": { const [best, other] = r.streaks; return <Body className="w-full">
      <div className="items-end gap-10 lg:flex"><div><p className="text-xl font-bold sm:text-3xl">Your longest streak</p>
        <Echo text={num(best.streak)} copies={2} className={cx(BIG, "mt-[0.62em]")}><CountUp to={best.streak} /></Echo></div>
        <BrickPile count={best.streak} what={best.kind === "week" ? "week" : "session"} fill={tone.bar} animate className="mt-6 min-w-0 flex-1 max-lg:max-w-md" /></div>
      <Say>{best.kind === "week" ? "weeks" : "sessions"} in a row: {best.habit.name}</Say><SourceTag source="Calculated" className="mt-3" />
      {other && <p className="mt-3 text-lg">Longest by the week: <strong>{other.habit.name}</strong>, {countUnits(other.streak, "week")} in a row.</p>}
    </Body>; }
    case "busiest": return r.busiest && <>
      <Sun className="-right-[18%] h-[38%] text-main max-lg:-top-[10%] lg:-bottom-[12%] lg:h-[85%]" />
      <Body><p className="text-xl font-bold sm:text-3xl">{r.busiest.ties === 1 ? "Your busiest day" : "The most you did in one day"}</p>
        <h2 className="display mt-3 text-[clamp(4rem,19vw,min(14rem,24dvh))] leading-[0.86]">{(r.busiest.ties === 1 ? fmt(r.busiest.date, "EEEE,d MMMM") : `${r.busiest.count},things`).split(",").map((w, n) => <span key={w} className="slam block w-max max-w-full origin-left" style={land(n * 2)}>{w} </span>)}</h2>
        <Say i={4}>{r.busiest.ties === 1 ? `${plural(r.busiest.count, "thing")} done in one day.` : `You reached it on ${r.busiest.ties} days, first on ${fmt(r.busiest.date, "d MMMM")}.`}</Say><SourceTag source="Calculated" className="mt-3" /></Body>
    </>;
    case "finished": { const all = [...r.goalsCompleted.map((g) => ({ id: g.id, title: g.title, kind: "Goal" })), ...r.milestones.map((m) => ({ id: m.id, title: m.title, kind: m.kind === "project" ? "Project" : "Milestone" }))]; return <Body className="w-full">
      <Title source="Recorded">{all.length} finished for good</Title>
      <ul>{all.slice(0, 6).map((x, n) => <Row key={x.id} i={n} lead={<Checker className="size-5 shrink-0 self-center [--cell:10px]" />}><span className="min-w-0 flex-1 text-xl font-bold break-words sm:text-2xl">{x.title}</span><span className="data shrink-0 font-semibold">{x.kind}</span></Row>)}</ul>{rest(all.length, 6)}
    </Body>; }
    case "categories": return <Body className="w-full"><Title source="Calculated">Where the work went</Title><Bars tall bar={tone.bar} unit="done" rows={r.categories.slice(0, 5).map((c) => ({ id: c.id, label: c.name, value: c.stats.things }))} />{rest(r.categories.length, 5)}</Body>;
    case "hours": return <>
      <Sun className="-top-[10%] -right-[15%] h-[38%] text-ink lg:h-[80%]" />
      <Body><Echo text={num(s.hours)} copies={2} className={cx(BIG, "mt-[0.62em]")}><CountUp to={s.hours} /></Echo><Say>{s.hours === 1 ? "hour" : "hours"} logged towards your goals.</Say><SourceTag source="Recorded" className="mt-3" /></Body>
    </>;
    case "moved": return <Body className="w-full">
      <Title source="Calculated">Goals that moved</Title>
      <ul>{r.moved.slice(0, 5).map(({ goal, before, after }, n) => <Row key={goal.id} i={n} lead={<ArrowRight aria-hidden className="size-7 shrink-0 self-center" strokeWidth={3} />}><span className="min-w-0 flex-1 text-xl font-bold break-words sm:text-2xl">{goal.title}</span><span className="data shrink-0 font-semibold">{before === null ? "Up" : `${before}%`} to {after}%{goal.progress_type === "habits" && " consistent"}</span></Row>)}</ul>{rest(r.moved.length, 5)}
    </Body>;
    case "awards": return <Body className="w-full"><Title source="Recorded">{r.awards.length === 1 ? "Achievement unlocked" : "Achievements unlocked"}</Title>
      <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">{r.awards.slice(0, 6).map((a, n) => <li key={a.key} className="min-w-0"><span className="slam inline-block border-4 border-ink bg-paper p-2" style={land(n * 2 + 1)}><Stamp id={a.key} unlocked className="size-20 sm:size-28" /></span><p className="mt-2 line-clamp-2 font-bold break-words sm:text-lg">{a.name}</p><p className="data">{fmt(a.date, "d MMM")}</p></li>)}</ul>{rest(r.awards.length, 6)}</Body>;
    case "words": return <Body className="w-full"><Title source="Recorded">In your words</Title>
      <ul className="grid gap-6">{notes.map((n) => <li key={n.id} className="border-l-8 border-current pl-4"><p className="data">{n.date}</p>{n.heading && <p className="font-bold">{n.heading}</p>}<p className="max-w-prose text-lg break-words whitespace-pre-wrap">{n.body}</p></li>)}</ul></Body>;
    case "summary": {
      const lines: [string, string, Source][] = [
        ["Things done", num(s.things), "Calculated"], ["Active days", num(s.activeDays), "Calculated"], ["Habit sessions", num(s.sessions), "Recorded"],
        ...(s.consistency === null ? [] : [["Habit consistency", `${s.consistency}%`, "Calculated"] as [string, string, Source]]),
        ["Milestones finished", num(s.milestones), "Recorded"], ["Goals completed", num(r.goalsCompleted.length), "Recorded"],
      ];
      return <Body className="grid w-full gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0"><Title>{p.label}{p.state === "so far" && ", so far"}</Title>
          <dl className="grid grid-cols-2 border-t-4 border-l-4 border-current sm:grid-cols-3">{lines.map(([l, v, src], n) => <div key={l} className="drop flex flex-col-reverse justify-end border-r-4 border-b-4 border-current p-3 sm:p-4" style={land(n + 1)}><dt className="font-semibold">{l}<SourceTag source={src} className="flex! mt-0.5" /></dt><dd className="display text-4xl sm:text-6xl">{v}</dd></div>)}</dl>
          <Barcode days={days} p={p} className="mt-5" /></div>
        <div className="relative min-h-56 overflow-hidden border-4 border-current max-lg:hidden">{city(VIEWS.summary, "inset-0 size-full object-cover")}</div>
      </Body>;
    }
  }
}
