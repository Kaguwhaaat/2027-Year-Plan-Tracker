"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { fmt } from "@/lib/dates";
import { GROUPS, personalAwards, readUnlock, withinReach, type Award, type AwardGroup } from "@/lib/personal-awards";
import type { AchievementUnlock } from "@/lib/types";
import { useWorkspace } from "./app/workspace-provider";
import { Stamp } from "./app/stamp";
import { Panes, type Pane } from "./panes";
import { cx, Empty, PageHeader, ProgressBar, Switcher } from "./ui";

type Got = Map<string, AchievementUnlock>;
const percentOf = (a: { value: number; target: number }) => Math.floor((Math.min(a.value, a.target) / a.target) * 100);

export function Achievements() {
  const { ws, today } = useWorkspace();
  const [group, setGroup] = useState<AwardGroup>("goal");
  const awards = useMemo(() => personalAwards(ws, today), [ws, today]);
  const got: Got = useMemo(() => new Map(ws.achievement_unlocks.map((u) => [u.key, u])), [ws.achievement_unlocks]);
  const near = withinReach(awards, new Set(got.keys()), 3);
  const known = new Set([...ACHIEVEMENTS, ...awards].map((a) => a.key));
  const kept = ws.achievement_unlocks.filter((u) => !known.has(u.key));

  const cards = new Map<string, Award[]>();
  for (const a of awards) if (a.group === group && (!a.closed || got.has(a.key))) cards.set(a.card, [...(cards.get(a.card) ?? []), a]);

  const signed = ACHIEVEMENTS.filter((a) => got.has(a.key)).length;
  const panes: Pane[] = [
    ...(near.length ? [{ id: "near", label: "Within reach", body: (
      <ul className="grid gap-4 @2xl:grid-cols-3">
        {near.map((a) => (
          <li key={a.key} className="panel flex flex-col p-4">
            <div className="flex items-center gap-4"><Stamp id={a.key} unlocked={false} className="size-16 shrink-0" /><h3 className="min-w-0 text-lg leading-snug font-bold break-words">{a.name}</h3></div>
            <p className="mt-3">{a.requirement}</p>
            <div className="mt-auto pt-4"><p className="data mb-1.5">{a.progress}</p><ProgressBar percent={percentOf(a)} label={`${a.name} progress`} /></div>
          </li>
        ))}
      </ul>
    ) }] : []),
    { id: "plan", label: "From your plan", slot: "awards", action: <Switcher label="Kind of award" value={group} onChange={setGroup} options={(Object.keys(GROUPS) as AwardGroup[]).map((value) => ({ value, label: GROUPS[value] }))} />,
      body: cards.size ? <ul className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">{[...cards].map(([id, list]) => <AwardCard key={id} list={list} got={got} />)}</ul>
        : group === "goal" ? <Empty title="No goals yet" action={<Link href="/goals" className="font-semibold underline underline-offset-4">Go to Goals</Link>}>Each goal you add brings its own awards, named after it.</Empty>
          : <Empty title="No habits yet" action={<Link href="/tracker" className="font-semibold underline underline-offset-4">Go to Daily Tracker</Link>}>Each habit you add brings its own awards, named after it.</Empty> },
    { id: "certificates", label: "Certificates", slot: "awards", action: <p className="data">{signed} of {ACHIEVEMENTS.length} signed off</p>, body: (
    <ul className="grid gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3">
      {ACHIEVEMENTS.map((a) => {
        const u = got.get(a.key);
        const value = Math.min(a.target, a.measure(ws, today).value);
        return (
          <li key={a.key} className={cx("relative flex flex-col border-2 border-ink p-4", u ? "group border-3 bg-panel" : "blueprint border-dashed")}>
            <div className="flex items-start gap-5">
              <Stamp id={a.key} unlocked={Boolean(u)} className={cx("size-22 shrink-0", u && "-rotate-6 transition-transform duration-150 group-hover:rotate-0")} />
              <div><h3 className="display text-2xl">{a.name}</h3><p className="mt-1.5">{a.description}</p></div>
            </div>
            <p className="mt-5"><strong>To earn it:</strong> {a.requirement}</p>
            <div className="mt-auto pt-5">
              {u ? <div className="border-t-2 border-ink pt-3"><p className="font-semibold">Unlocked {fmt(u.unlocked_on)}</p>{u.evidence && <p className="break-words text-muted">{u.evidence}</p>}</div>
                : <><p className="data mb-1.5">Locked. {value} of {a.target} {a.unit}</p><ProgressBar percent={Math.floor((value / a.target) * 100)} label={`${a.name} progress`} /></>}
            </div>
          </li>
        );
      })}
    </ul>
    ) },
    ...(kept.length ? [{ id: "kept", label: "Kept from earlier", slot: "awards", body: <>
      <p className="mb-4 max-w-prose">These came from goals, habits or records you&apos;ve since changed or deleted. They&apos;re still yours.</p>
      <ul className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">{kept.map((u) => <li key={u.key} className="panel flex items-center gap-4 p-4"><Stamp id={u.key} unlocked className="size-16 shrink-0" /><Earned u={u} /></li>)}</ul>
    </> }] : []),
  ];

  return (
    <>
      <PageHeader art="awards" tone="accent" title="Achievements" intro={`${got.size} ${got.size === 1 ? "award" : "awards"} earned. Once earned, always yours.`} />
      <Panes label="Achievements" panes={panes} slots={{ awards: { label: "Your awards" } }}
        className={near.length ? "grid-cols-[minmax(0,3fr)_minmax(0,8fr)] gap-6 lg:grid one:grid-rows-[minmax(0,1fr)]" : "one:flex one:flex-col"} />
    </>
  );
}

function Earned({ u }: { u: AchievementUnlock }) {
  const { name, detail } = readUnlock(u);
  return <div className="min-w-0 break-words"><p className="font-bold">{name}</p>{detail && <p>{detail}</p>}<p className="data text-muted">Unlocked {fmt(u.unlocked_on)}</p></div>;
}

/** One goal, habit or total: a row of badges for each thing it counts, then the next one to earn. */
function AwardCard({ list, got }: { list: Award[]; got: Got }) {
  const { title, href } = list[0];
  const rows = [...new Set(list.map((a) => a.row))].sort((a, b) => Number(a === "Records") - Number(b === "Records"));
  const earned = list.flatMap((a) => got.get(a.key) ?? []);
  // Steps come in order, so the next one in each row is the first not earned. The nearest of those is shown.
  const next = rows.flatMap((row) => list.find((a) => a.row === row && !a.closed && !got.has(a.key)) ?? []).sort((a, b) => b.value / b.target - a.value / a.target)[0];
  return (
    <li className="panel flex flex-col p-4 sm:p-5">
      <h3 className="text-xl leading-snug font-bold break-words">{href ? <Link href={href} className="underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink">{title}</Link> : title}</h3>
      {rows.map((row) => (
        <div key={row} className="mt-3">
          {rows.length > 1 && <p className="data text-muted">{row}</p>}
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {list.filter((a) => a.row === row).map((a) => <li key={a.key}><Stamp id={a.key} unlocked={got.has(a.key)} className="size-14" /><span className="sr-only">{a.name}, {got.has(a.key) ? "earned" : "not earned yet"}</span></li>)}
          </ul>
        </div>
      ))}
      <div>
        {next && <div className="pt-5">
          <p><strong>Next:</strong> {next.requirement}</p>
          <p className="data mt-1 mb-1.5">{next.progress}</p>
          {next.target > 1 && <ProgressBar percent={percentOf(next)} label={`${next.name} progress`} />}
        </div>}
        {earned.length > 0 && <details className="mt-4 border-t-2 border-ink pt-3">
          <summary className="cursor-pointer font-semibold">{earned.length} earned</summary>
          <ul className="mt-3 grid gap-3">{earned.map((u) => <li key={u.key}><Earned u={u} /></li>)}</ul>
        </details>}
      </div>
    </li>
  );
}
