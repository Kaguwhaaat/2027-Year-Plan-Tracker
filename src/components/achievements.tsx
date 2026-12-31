"use client";

import { ACHIEVEMENTS } from "@/lib/achievements";
import { fmt } from "@/lib/dates";
import { useWorkspace } from "./app/workspace-provider";
import { Stamp } from "./app/stamp";
import { cx, PageHeader, ProgressBar } from "./ui";

export function Achievements() {
  const { ws, today } = useWorkspace();
  const got = new Map(ws.achievement_unlocks.map((u) => [u.key, u]));
  return (
    <>
      <PageHeader title="Achievements" intro={`${ACHIEVEMENTS.filter((a) => got.has(a.key)).length} of ${ACHIEVEMENTS.length} certificates signed off. Each one is earned from work you've recorded, and once earned it's yours to keep.`} />
      <ul className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const u = got.get(a.key);
          const value = Math.min(a.target, a.measure(ws, today).value);
          return (
            <li key={a.key} className={cx("relative flex flex-col border-2 border-ink p-5 sm:p-6", u ? "bg-panel" : "blueprint border-dashed")}>
              <div className="flex items-start gap-5">
                <Stamp id={a.key} unlocked={Boolean(u)} className={cx("size-28 shrink-0", u && "-rotate-6")} />
                <div><h2 className="display text-3xl">{a.name}</h2><p className="mt-1.5">{a.description}</p></div>
              </div>
              <p className="mt-5"><strong>To earn it:</strong> {a.requirement}</p>
              <div className="mt-auto pt-5">
                {u ? <div className="border-t-2 border-ink pt-3"><p className="font-semibold">Unlocked {fmt(u.unlocked_on)}</p>{u.evidence && <p className="text-muted">{u.evidence}</p>}</div>
                  : <><p className="data mb-1.5">Locked. {value} of {a.target} {a.unit}</p><ProgressBar percent={Math.floor((value / a.target) * 100)} label={`${a.name} progress`} /></>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
