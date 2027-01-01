"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { fmt } from "@/lib/dates";
import { verdict, type Guess, type Report } from "@/lib/reports";
import { SLIDE_SECONDS } from "@/lib/score";
import { Stamp } from "../app/stamp";
import { cx } from "../ui";
import { BEAT, Body, land, Title } from "./slide-parts";
import { Checker } from "./poster";

/* The parts of the story a person can touch. Each one also works by keyboard, and opens by itself while the story plays. */
const PRESS = "border-4 border-current font-bold transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5";
const stop = (e: PointerEvent) => e.stopPropagation(); // this swipe is for the thing being touched, not for the story

/** Ask first, tell after. The choices are always real ones from the same report. */
export function GuessSlide({ guess, onAnswer }: { guess: Guess; onAnswer: (id: string) => void }) {
  return (
    <Body className="w-full">
      <Title>{guess.question}</Title>
      <ul className="grid max-w-4xl gap-3 sm:grid-cols-2">{guess.options.map((o, n) => (
        <li key={o.id} className="drop grid" style={land(n + 1)}><button type="button" onClick={() => onAnswer(o.id)} className={cx(PRESS, "min-h-16 px-4 py-3 text-left text-xl break-words sm:text-2xl")}>{o.label}</button></li>
      ))}</ul>
      <button type="button" onClick={() => onAnswer("")} className="mt-5 min-h-11 font-bold underline decoration-2 underline-offset-4">Just show me</button>
    </Body>
  );
}
export const Verdict = ({ guess, choice }: { guess: Guess | null; choice: string | undefined }) => {
  const text = guess && choice !== undefined ? verdict(guess, choice) : null;
  return text && <p role="status" className="cut mb-4 w-fit max-w-full bg-ink px-3 py-1.5 text-lg font-bold break-words text-paper">{text}</p>;
};

/** The period's awards, sealed. Pull the strip along its dots, or press the pack. */
export function CardPack({ r, label, onOpen }: { r: Report; label: string; onOpen: () => void }) {
  const [tear, setTear] = useState(0);
  const [torn, setTorn] = useState(false);
  const from = useRef<number | null>(null);
  const pulled = useRef(false);
  const open = () => {
    if (torn) return;
    setTorn(true);
    setTimeout(onOpen, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : BEAT * 1.5);
  };
  const end = () => {
    if (from.current !== null && tear > 0.55) open();
    else setTear(0);
    from.current = null;
  };
  const n = r.awards.length;
  return (
    <Body className="grid w-full justify-items-center gap-5 text-center">
      <button type="button" aria-label={`Tear open your pack of ${label}`} className="slam group relative block aspect-[5/7] h-[min(54dvh,27rem)] touch-none text-ink select-none"
        style={{ "--tear": torn ? 1 : tear } as CSSProperties}
        onClick={() => { if (!pulled.current) open(); }}
        onPointerDown={(e) => { stop(e); from.current = e.clientX; pulled.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (from.current === null || torn) return; const d = e.clientX - from.current; if (Math.abs(d) > 8) pulled.current = true; setTear(Math.max(0, Math.min(1, d / (e.currentTarget.clientWidth * 0.8)))); }}
        onPointerUp={(e) => { stop(e); end(); }} onPointerCancel={() => { setTear(0); from.current = null; }}>
        <span className={cx("pack-body absolute inset-x-0 top-[13%] bottom-0 flex flex-col justify-between border-4 border-ink bg-paper p-4 transition-transform group-hover:translate-y-1", torn && "translate-y-3!")}>
          <Checker className="h-4 [--cell:8px]" />
          <span><span className="display block text-[min(9rem,17dvh)] leading-[0.86] text-main">{n}</span><span className="display block text-2xl sm:text-3xl">{n === 1 ? "award" : "awards"} inside</span></span>
          <span className="data block font-semibold">{r.period.label}</span>
        </span>
        <span className={cx("pack-strip absolute inset-x-0 top-0 grid h-[15%] place-items-center border-4 border-b-0 border-ink bg-accent", torn && "pack-gone")}>
          <span className="data flex items-center gap-2 font-semibold">Tear here<ArrowRight aria-hidden className="size-4" /></span>
        </span>
      </button>
      <p className="font-bold">Pull the strip, or press the pack.</p>
    </Body>
  );
}

const SHOWN = 6;
/** Face down until turned over. Left to play, they turn themselves, two to a beat. */
export function Cards({ r, auto, byHand, faceUp, onTurn, onAll, rest }: { r: Report; auto: boolean; /** Just torn open by the reader, who will want the first card next. */ byHand: boolean; faceUp: boolean; onTurn: () => void; onAll: () => void; rest: React.ReactNode }) {
  const cards = r.awards.slice(0, SHOWN);
  const [up, setUp] = useState<ReadonlySet<number>>(() => new Set(faceUp ? cards.map((_, n) => n) : []));
  const box = useRef<HTMLUListElement>(null);
  const left = cards.length - up.size;
  const turn = (list: number[], focus: boolean) => {
    const next = new Set([...up, ...list]);
    setUp(next);
    onTurn();
    if (next.size === cards.length) onAll();
    if (!focus) return;
    const wait = cards.findIndex((_, n) => !next.has(n));
    (box.current?.querySelector<HTMLElement>(`[data-card="${wait}"]`) ?? box.current?.closest("dialog")?.querySelector<HTMLElement>("[data-next]"))?.focus();
  };
  useEffect(() => { if (byHand) box.current?.querySelector<HTMLElement>("[data-card]")?.focus(); }, [byHand]);
  useEffect(() => {
    if (!auto || !left) return;
    const t = setTimeout(() => turn([cards.findIndex((_, n) => !up.has(n))], false), BEAT * 2);
    return () => clearTimeout(t);
  });
  return (
    <Body className="w-full">
      <Title source="Recorded">{r.awards.length === 1 ? "Achievement unlocked" : "Achievements unlocked"}</Title>
      <ul ref={box} className="grid grid-cols-3 gap-2.5 sm:gap-4 lg:grid-cols-6">{cards.map((a, n) => (
        <li key={a.key} className="drop relative min-w-0 [perspective:900px]" style={land(n * 0.5)}>
          <div className={cx("card grid h-full", up.has(n) && "card-up")}>
            <div aria-hidden={!up.has(n)} className="card-front flex min-h-40 flex-col border-4 border-ink bg-paper p-2 text-ink sm:min-h-64 sm:p-3">
              <Stamp id={a.key} unlocked className="mx-auto size-16 sm:size-28" />
              <h3 className="mt-2 line-clamp-4 text-sm leading-tight font-bold break-words sm:text-lg">{a.name}</h3><p className="data mt-auto pt-1 max-sm:text-[0.6875rem]">{fmt(a.date, "d MMM")}</p>
            </div>
            <div aria-hidden className="card-back grid place-items-center border-4 border-ink bg-main text-white"><Checker className="absolute inset-2 opacity-25 [--cell:20px]" /><span className="display relative bg-main px-2 pb-1 text-5xl sm:text-6xl">27</span></div>
          </div>
          {!up.has(n) && <button type="button" data-card={n} aria-label={`Turn over card ${n + 1} of ${cards.length}`} className="absolute inset-0" onClick={() => turn([n], true)} />}
        </li>
      ))}</ul>
      {left > 0 ? <button type="button" onClick={() => turn(cards.map((_, n) => n), true)} className="mt-4 min-h-11 font-bold underline decoration-2 underline-offset-4">{left === 1 ? "Turn it over" : "Turn them all over"}</button> : rest}
    </Body>
  );
}

/** One goal at a time. Swipe, press the arrows, or use the arrow keys while it has focus. */
export function GoalCarousel({ r, bar, auto, onTouch, rest }: { r: Report; bar: string; auto: boolean; onTouch: () => void; rest: React.ReactNode }) {
  const goals = r.moved.slice(0, 5);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLUListElement>(null);
  const show = (n: number) => {
    const to = Math.max(0, Math.min(goals.length - 1, n));
    const el = box.current, card = el?.children[to] as HTMLElement | undefined;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft, behavior: calm ? "auto" : "smooth" });
    setAt(to);
  };
  useEffect(() => {
    if (!auto || at >= goals.length - 1) return;
    const t = setTimeout(() => show(at + 1), (SLIDE_SECONDS * 1000) / goals.length);
    return () => clearTimeout(t);
  });
  const move = (n: number) => { onTouch(); show(at + n); };
  return (
    <Body className="w-full">
      <Title source="Calculated">Goals that moved</Title>
      <ul ref={box} tabIndex={goals.length > 1 ? 0 : undefined} aria-label="Goals that moved" className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3 [scrollbar-width:none] touch-pan-x touch-pan-y data-many:pr-[14%] sm:data-many:pr-[calc(100%-30rem)]" data-many={goals.length > 1 || undefined}
        onPointerDown={(e) => { stop(e); if (goals.length > 1) onTouch(); }} onPointerUp={stop}
        onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d && at + d >= 0 && at + d < goals.length) { e.stopPropagation(); e.preventDefault(); move(d); } }}
        onScroll={(e) => { const el = e.currentTarget, cards = [...el.children] as HTMLElement[]; const far = (c: HTMLElement) => Math.abs(c.offsetLeft - cards[0].offsetLeft - el.scrollLeft); if (!auto) setAt(cards.reduce((best, c, n) => (far(c) < far(cards[best]) ? n : best), 0)); }}>
        {goals.map(({ goal, before, after }, n) => (
          <li key={goal.id} className={cx("drop grid shrink-0 snap-start grid-cols-[minmax(0,1fr)_4.5rem] gap-4 border-4 border-current p-4 sm:grid-cols-[minmax(0,1fr)_7rem] sm:p-5", goals.length > 1 ? "w-[86%] sm:w-[30rem]" : "w-full max-w-2xl")} style={land(n + 1)}>
            <div className="flex min-w-0 flex-col justify-between gap-6"><h3 className="line-clamp-4 text-xl leading-snug font-bold break-words sm:text-3xl">{goal.title}</h3>
              <div><p className="display text-6xl sm:text-8xl">{after}%</p><p className="mt-1 font-bold">{before === null ? "First progress recorded" : `${after >= before ? "Up" : "Down"} from ${before}%`}{goal.progress_type === "habits" && ", consistency"}</p></div></div>
            {/* The goal as a tower: the floors already there, then this period's in the bar colour. */}
            <div aria-hidden className="relative h-full min-h-44 border-4 border-current">
              <span className="absolute inset-x-0 bottom-0 bg-current opacity-35" style={{ height: `${Math.min(before ?? 0, after)}%` }} />
              <span className="facade erect absolute inset-x-0 origin-bottom" style={{ bottom: `${Math.min(before ?? 0, after)}%`, height: `${Math.max(0, after - (before ?? 0))}%`, backgroundColor: bar, animationDelay: `${(n + 2) * BEAT}ms` }} />
            </div>
          </li>
        ))}
      </ul>
      {goals.length > 1 && <div className="mt-2 flex items-center gap-3">
        <button type="button" aria-label="Previous goal" disabled={at === 0} onClick={() => move(-1)} className={cx(PRESS, "grid size-12 place-items-center disabled:opacity-35")}><ArrowLeft className="size-5" /></button>
        <button type="button" aria-label="Next goal" disabled={at === goals.length - 1} onClick={() => move(1)} className={cx(PRESS, "grid size-12 place-items-center disabled:opacity-35")}><ArrowRight className="size-5" /></button>
        <p className="data font-semibold" aria-live="polite">Goal {at + 1} of {goals.length}</p>
      </div>}
      {rest}
    </Body>
  );
}
