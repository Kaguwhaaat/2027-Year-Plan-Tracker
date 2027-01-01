"use client";

import { Pause, Play } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Ticker } from "./report/poster";
import { useBuild } from "./use-build";

/** Parts inside that are marked `on-scroll-*` build as they come into view. */
export function Builds({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useBuild(ref, null);
  return <div ref={ref} data-stage className={className}>{children}</div>;
}

/** The running strip, and the switch for everything that moves by itself on the page. */
export function RunningStrip({ items }: { items: string[] }) {
  const [paused, setPaused] = useState(false);
  const flip = (el: HTMLElement) => {
    el.closest("[data-stage]")?.toggleAttribute("data-paused", !paused);
    setPaused(!paused);
  };
  return (
    <div className="on-ink relative flex items-stretch border-y-4 border-ink bg-coal text-chalk">
      <Ticker items={items} className="min-w-0 flex-1 py-3" />
      <button type="button" onClick={(e) => flip(e.currentTarget)} aria-label={paused ? "Play the moving parts" : "Pause the moving parts"} className="grid w-14 shrink-0 place-items-center border-l-4 border-chalk bg-coal -outline-offset-4 hover:bg-accent hover:text-coal motion-reduce:hidden">{paused ? <Play className="size-5" /> : <Pause className="size-5" />}</button>
    </div>
  );
}
