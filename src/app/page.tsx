import Link from "next/link";
import { GoalDemo, MapDemo } from "@/components/landing-demos";
import { Logo } from "@/components/logo";
import { Stamp } from "@/components/app/stamp";
import { TrendChart } from "@/components/charts";
import { ButtonLink } from "@/components/ui";
import { YearWall } from "@/components/year-wall";
import { ACHIEVEMENTS } from "@/lib/achievements";

const STEPS = [
  ["Plan", "Put 2027 in the middle of a blank sheet. Branch out into the parts of life you want to work on."],
  ["Build", "Break each goal into milestones, tasks and habits until the next step is small enough to do."],
  ["Track", "Tick off what's planned today. Habits only count the days you scheduled, so rest is never a failure."],
  ["Achieve", "Look back at what you recorded, see what moved, and decide what comes next."],
];
const WEEKS = [3, 5, 4, 7, 6, 9, 8, 6, 10, 11, 9, 12].map((value, i) => ({ label: `Wk ${i + 1}`, value }));

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 py-4 sm:px-10">
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-2 sm:gap-4"><Link href="/login" className="px-2 py-2 font-semibold underline-offset-4 hover:underline lg:text-white">Log in</Link></nav>
      </header>
      <main>
        <section className="relative -mt-20 border-b-4 border-ink pt-20">
          <div className="blueprint absolute inset-0" aria-hidden />
          <div className="absolute inset-0 bg-main max-lg:hidden [clip-path:polygon(72%_0,100%_0,100%_100%,47%_100%)]" aria-hidden />
          <div className="absolute inset-0 bg-coal max-lg:hidden [clip-path:polygon(70.2%_0,71.2%_0,46.2%_100%,45.2%_100%)]" aria-hidden />
          <div className="relative grid grid-cols-[minmax(0,1fr)] gap-10 px-5 pt-10 pb-12 sm:px-10 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-14">
            <div className="self-center">
              <h1 className="display text-[clamp(3rem,14.5vw,9rem)] leading-none whitespace-nowrap sm:text-[12.3vw] lg:text-[clamp(5rem,8.3vw,9.5rem)]">
                <span className="block">Your year.</span><span className="block sm:ml-[0.55em] lg:ml-0">Your blueprint.</span><span className="block sm:ml-[1.1em] lg:ml-0">Your build.</span>
              </h1>
              <p className="mt-7 max-w-[34ch] bg-paper text-xl font-medium">Turn your ambitions into a plan. Build consistency, track your progress and make 2027 a year of meaningful achievements.</p>
              <div className="mt-7 flex flex-wrap gap-3"><ButtonLink href="/signup" size="lg">START BUILDING</ButtonLink><ButtonLink href="#platform" size="lg" variant="outline" className="bg-paper">EXPLORE THE PLATFORM</ButtonLink></div>
            </div>
            <div className="self-end max-lg:-mx-5 max-lg:bg-main max-lg:p-5 sm:max-lg:-mx-10 sm:max-lg:p-10 lg:pl-[22%]">
              <YearWall tone="red" animate className="w-full lg:hidden" />
              <YearWall tone="red" animate stacked className="ml-auto max-h-[62dvh] w-full max-lg:hidden" />
              <p className="mt-5 text-right text-lg font-semibold text-white">365 bricks. One for every day you show up.</p>
            </div>
          </div>
        </section>

        <section id="platform" className="grid gap-8 px-5 py-20 sm:px-10 lg:grid-cols-12 lg:py-28">
          <h2 className="display text-5xl sm:text-7xl lg:col-span-7">Resolutions fade. Structures stand.</h2>
          <div className="grid content-end gap-4 text-lg lg:col-span-5"><p>2027: The Year Under Construction is a planning headquarters for one person and one year. You draw the plan, break it down, and record the work as it happens.</p><p>It never asks for a perfect week. It asks what you want to build, why it matters, and what the next piece is.</p></div>
        </section>

        <section aria-labelledby="how" className="on-ink bg-coal px-5 py-20 text-paper sm:px-10">
          <h2 id="how" className="display mb-12 text-5xl sm:text-6xl">How it works</h2>
          <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([t, d], i) => (
            <li key={t} className="border-t-8 border-main pt-4"><p className="display text-4xl"><span className="mr-3 text-accent">{i + 1}</span>{t}</p><p className="mt-3 max-w-prose">{d}</p></li>
          ))}</ol>
        </section>

        <section className="px-5 py-20 sm:px-10 lg:py-28">
          <div className="mb-8 grid gap-6 lg:grid-cols-12"><h2 className="display text-5xl sm:text-7xl lg:col-span-7">See the whole year at once</h2><p className="self-end text-lg lg:col-span-5">The Year Map connects every category, goal, milestone, task and habit back to 2027. Drag these around. Moving something never changes what it belongs to.</p></div>
          <MapDemo />
        </section>

        <section className="grid items-center gap-12 border-t-4 border-ink bg-accent px-5 py-20 sm:px-10 lg:grid-cols-2 lg:py-28">
          <div><h2 className="display text-5xl sm:text-7xl">Goals that measure themselves honestly</h2><p className="mt-6 max-w-prose text-lg">Count books, log hours, tick off tasks or follow milestones. Each goal has its own yardstick, and the bar only moves when you do. Try it.</p></div>
          <GoalDemo />
        </section>

        <section className="grid items-center gap-12 border-t-4 border-ink px-5 py-20 sm:px-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:py-28">
          <figure className="panel order-last p-5 lg:order-first"><figcaption className="mb-4 font-bold">Things done each week (example data)</figcaption><TrendChart data={WEEKS} name="Things done" height={260} /></figure>
          <div><h2 className="display text-5xl sm:text-7xl">Watch it take shape</h2><p className="mt-6 max-w-prose text-lg">See streaks that respect your schedule, how consistent you&apos;ve been, and which weeks carried the year. At the end of each month, write down what you built and what you learned.</p></div>
        </section>

        <section className="blueprint border-t-4 border-ink px-5 py-20 sm:px-10 lg:py-28">
          <h2 className="display max-w-4xl text-5xl sm:text-7xl">Work worth signing off</h2>
          <p className="mt-6 max-w-prose bg-paper text-lg">Six certificates, each earned from work you&apos;ve recorded. Nothing is handed out for logging in.</p>
          <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 xl:grid-cols-6">{ACHIEVEMENTS.map((a, i) => <li key={a.key}><Stamp id={a.key} unlocked className={["w-full max-w-40", i % 2 ? "rotate-3" : "-rotate-6"].join(" ")} /><h3 className="mt-4 text-lg font-bold">{a.name}</h3><p>{a.description}</p></li>)}</ul>
        </section>

        <section className="relative overflow-hidden border-t-4 border-ink bg-main px-5 py-24 text-white sm:px-10 lg:py-36">
          <div className="absolute inset-0 bg-coal [clip-path:polygon(72%_0,100%_0,100%_100%,52%_100%)] max-md:hidden" aria-hidden />
          <div className="relative"><h2 className="display max-w-4xl text-6xl sm:text-8xl">Lay the first brick</h2><ButtonLink href="/signup" size="lg" variant="accent" className="mt-10">START BUILDING</ButtonLink></div>
        </section>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-6 border-t-4 border-ink px-5 py-8 sm:px-10"><Logo /><p className="font-semibold">Plan. Build. Track. Achieve.</p></footer>
    </div>
  );
}
