import Link from "next/link";
import type { CSSProperties } from "react";
import { GoalDemo, MapDemo } from "@/components/landing-demos";
import { Logo } from "@/components/logo";
import { Builds, RunningStrip } from "@/components/landing-motion";
import { Checker, Halftone } from "@/components/report/poster";
import { Skyline } from "@/components/skyline";
import { Stamp } from "@/components/app/stamp";
import { TrendChart } from "@/components/charts";
import { ButtonLink } from "@/components/ui";
import { YearWall } from "@/components/year-wall";
import { ACHIEVEMENTS } from "@/lib/achievements";

/* Each step has a drawing that inks itself in. */
const STEPS = [
  { name: "Plan", text: "Put 2027 in the middle of a blank sheet. Branch out into the parts of life you want to work on.", slab: "bg-main text-white", art: "M8 54H56V86H8ZM56 70H92M92 26V114M92 26H122M92 70H122M92 114H122M122 10H192V42H122ZM122 54H192V86H122ZM122 98H192V130H122Z" },
  { name: "Build", text: "Break each goal into milestones, tasks and habits until the next step is small enough to do.", slab: "bg-accent text-coal", art: "M8 102H68V130H8ZM68 102H130V130H68ZM130 102H192V130H130ZM38 74H100V102H38ZM100 74H162V102H100ZM68 46H130V74H68ZM100 10V34M90 24L100 36L110 24" },
  { name: "Track", text: "Tick off what's planned today. Habits only count the days you scheduled, so rest is never a failure.", slab: "bg-chalk text-coal", art: "M8 14H60V66H8ZM74 14H126V66H74ZM140 14H192V66H140ZM8 78H60V130H8ZM74 78H126V130H74ZM140 78H192V130H140ZM20 40L31 52L50 28M86 40L97 52L116 28M152 40L163 52L182 28M20 104L31 116L50 92" },
  { name: "Achieve", text: "Look back at what you recorded, see what moved, and decide what comes next.", slab: "bg-coal text-chalk", art: "M8 130H192M28 130V86H72V130M72 130V58H122V130M122 130V98H170V130M97 58V8M97 10H140L128 22L140 34H97M84 76H110M84 94H110M84 112H110M40 104H60M134 114H158" },
];
const WEEKS = [3, 5, 4, 7, 6, 9, 8, 6, 10, 11, 9, 12].map((value, i) => ({ label: `Wk ${i + 1}`, value }));

export default function Landing() {
  return (
    <Builds className="overflow-x-clip">
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 py-4 sm:px-10">
        <Logo large />
        <nav aria-label="Account" className="flex items-center gap-2 sm:gap-4"><Link href="/login" className="px-2 py-2 font-semibold underline-offset-4 hover:underline lg:text-white">Log in</Link></nav>
      </header>
      <main>
        <div>
        <section className="relative -mt-24 overflow-clip pt-24 sm:-mt-28 sm:pt-28">
          <div className="blueprint absolute inset-0" aria-hidden />
          <div className="absolute inset-0 bg-main max-lg:hidden [clip-path:polygon(72%_0,100%_0,100%_100%,47%_100%)]" aria-hidden><Skyline className="absolute right-0 bottom-0 h-[38%] w-[56%]" /></div>
          <div className="absolute inset-0 bg-coal max-lg:hidden [clip-path:polygon(70.2%_0,71.2%_0,46.2%_100%,45.2%_100%)]" aria-hidden />
          <div className="relative grid grid-cols-[minmax(0,1fr)] gap-10 px-5 pt-10 pb-12 sm:px-10 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-14">
            <div className="self-center">
              <h1 className="display text-[clamp(3rem,14.5vw,9rem)] leading-none whitespace-nowrap sm:text-[12.3vw] lg:text-[clamp(5rem,8.3vw,9.5rem)]">
                <span className="cut block">Your year.</span><span className="cut block [animation-delay:160ms] sm:ml-[0.55em] lg:ml-0">Your blueprint.</span><span className="cut block [animation-delay:320ms] sm:ml-[1.1em] lg:ml-0">Your build.</span>
              </h1>
              <p className="mt-7 max-w-[34ch] bg-paper text-xl font-medium">Turn your ambitions into a plan. Build consistency, track your progress and make 2027 a year of meaningful achievements.</p>
              <div className="mt-7 flex flex-wrap gap-3"><ButtonLink href="/signup" size="lg">START BUILDING</ButtonLink><ButtonLink href="#platform" size="lg" variant="outline" className="bg-paper">EXPLORE THE PLATFORM</ButtonLink></div>
            </div>
            <div className="relative max-lg:-mx-5 max-lg:-mb-12 max-lg:overflow-clip max-lg:bg-main max-lg:p-5 max-lg:pb-36 sm:max-lg:-mx-10 sm:max-lg:p-10 sm:max-lg:pb-48 lg:self-center lg:pb-[20dvh] lg:pl-[32%]">
              <Skyline className="absolute inset-x-0 bottom-0 h-32 w-full sm:h-44 lg:hidden" />
              <YearWall tone="red" animate className="w-full lg:hidden" />
              <YearWall tone="red" animate stacked className="ml-auto max-h-[50dvh] w-full max-lg:hidden" />
              <p className="relative mt-5 ml-auto w-fit bg-coal px-2 py-1 text-sm font-semibold whitespace-nowrap text-chalk sm:text-base">365 bricks. One for every day you show up.</p>
            </div>
          </div>
        </section>
        <RunningStrip items={["Plan", "Build", "Track", "Achieve", "2027"]} />
        </div>

        <section id="platform" className="grid gap-8 px-5 py-20 sm:px-10 lg:grid-cols-12 lg:py-28">
          <div className="overflow-clip lg:col-span-7"><h2 className="display on-scroll-wipe text-6xl sm:text-8xl"><span className="hollow">Resolutions fade.</span> Structures stand.</h2></div>
          <div className="grid content-end gap-4 text-lg lg:col-span-5"><p>2027: The Year Under Construction is a planning headquarters for one person and one year. You draw the plan, break it down, and record the work as it happens.</p><p>It never asks for a perfect week. It asks what you want to build, why it matters, and what the next piece is.</p></div>
        </section>

        <section aria-labelledby="how" className="border-t-4 border-ink px-5 py-20 sm:px-10">
          <h2 id="how" className="display mb-10 text-6xl sm:text-8xl">How it works</h2>
          {/* Each slab sticks a little lower than the last, so they pile up with every name still showing. */}
          <ol className="grid gap-6 after:h-32">{STEPS.map((s, i) => (
            <li key={s.name} className={`stack grid gap-x-10 gap-y-4 border-4 border-ink p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:px-8 ${s.slab}`} style={{ "--at": i } as CSSProperties}>
              <div><h3 className="display text-5xl leading-none sm:text-7xl"><span aria-hidden className="mr-4">{i + 1}</span>{s.name}</h3><p className="mt-6 max-w-[34ch] text-xl font-medium sm:text-2xl">{s.text}</p></div>
              <div className="self-end"><svg viewBox="0 0 200 140" aria-hidden className="on-scroll-draw h-28 w-full sm:h-52" fill="none" stroke="currentColor" strokeWidth="5"><path d={s.art} pathLength={1} /></svg></div>
            </li>
          ))}</ol>
        </section>

        <section className="px-5 py-20 sm:px-10 lg:py-28">
          <div className="mb-8 grid gap-6 lg:grid-cols-12"><h2 className="display text-5xl sm:text-7xl lg:col-span-7">See the whole year at once</h2><p className="self-end text-lg lg:col-span-5">The Year Map connects every category, goal, milestone, task and habit back to 2027. Drag these around. Moving something never changes what it belongs to.</p></div>
          <div className="border-8 border-ink"><div className="flex items-center justify-between gap-4 bg-ink px-3 pt-1 pb-3 text-paper"><p className="font-semibold">An example. Drag the nodes to rearrange them.</p><Checker className="h-5 w-24 shrink-0 max-sm:hidden [--cell:10px]" /></div><MapDemo /></div>
        </section>

        <section className="relative grid items-center gap-12 overflow-clip border-t-4 border-ink bg-accent px-5 py-20 sm:px-10 lg:grid-cols-2 lg:py-28">
          <Halftone className="pass absolute -top-40 -left-48 size-[34rem] text-main opacity-30 max-lg:hidden" />
          <div className="relative"><h2 className="display text-5xl sm:text-7xl">Goals that measure themselves honestly</h2><p className="mt-6 max-w-prose text-lg">Count books, log hours, tick off tasks or follow milestones. Each goal has its own yardstick, and the bar only moves when you do. Try it.</p></div>
          <div className="relative"><GoalDemo /></div>
        </section>

        <section className="grid items-center gap-12 border-t-4 border-ink px-5 py-20 sm:px-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:py-28">
          <figure className="panel order-last p-5 lg:order-first"><figcaption className="mb-4 font-bold">Things done each week (example data)</figcaption><TrendChart data={WEEKS} name="Things done" height={260} /></figure>
          <div><h2 className="display text-5xl sm:text-7xl">Watch it take shape</h2><p className="mt-6 max-w-prose text-lg">See streaks that respect your schedule, how consistent you&apos;ve been, and which weeks carried the year. At the end of each month, write down what you built and what you learned.</p></div>
        </section>

        <Strip />
        <section className="blueprint border-t-4 border-ink px-5 py-20 sm:px-10 lg:py-28">
          <h2 className="display max-w-4xl text-5xl sm:text-7xl">Work worth signing off</h2>
          <p className="mt-6 max-w-prose bg-paper text-lg">Six certificates, each earned from work you&apos;ve recorded. Nothing is handed out for logging in.</p>
          <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 xl:grid-cols-6">{ACHIEVEMENTS.map((a, i) => <li key={a.key} className="group"><div className={["max-w-40 transition-transform duration-200 [transition-timing-function:steps(4)] group-hover:rotate-0 group-hover:scale-110", i % 2 ? "rotate-3" : "-rotate-6"].join(" ")}><div className="on-scroll-stamp" style={{ animationDelay: `${i * 110}ms` }}><Stamp id={a.key} unlocked className="w-full" /></div></div><h3 className="mt-4 text-lg font-bold">{a.name}</h3><p>{a.description}</p></li>)}</ul>
        </section>

        <section className="relative overflow-clip border-t-4 border-ink bg-main pt-24 text-white lg:pt-32">
          <div className="relative z-10 px-5 sm:px-10"><h2 className="display max-w-4xl text-6xl sm:text-8xl">Lay the first brick</h2><ButtonLink href="/signup" size="lg" variant="accent" className="mt-10">START BUILDING</ButtonLink></div>
          <div className="lg:-mt-32"><Skyline onView className="block min-h-64 w-full" /></div>
        </section>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-6 border-t-4 border-ink px-5 py-8 sm:px-10"><Logo large /><p className="font-semibold">Plan. Build. Track. Achieve.</p></footer>
    </Builds>
  );
}

/** The certificates' names, pulled sideways by the reader's own scrolling. */
const Strip = () => <div aria-hidden className="overflow-clip border-t-4 border-ink bg-main py-3 text-white"><p className="pulled display flex w-max gap-8 text-4xl whitespace-nowrap sm:text-6xl">{[...ACHIEVEMENTS, ...ACHIEVEMENTS].map((a, i) => <span key={i} className={i % 2 ? "hollow" : undefined}>{a.name}</span>)}</p></div>;
