"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type TouchEvent } from "react";
import { tabForKey, tabForSwipe } from "@/lib/panes";
import { cx } from "./ui";

/*
 * Everyday pages fit one screen. `one:` is a window big enough for that: there, panels scroll inside themselves.
 * Narrower than `lg`, the sections are tabs and the page scrolls. A short, wide window simply scrolls as a whole.
 */
const WIDE = "(min-width: 64rem)";
const onWide = (f: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => true);

// The browser only remembers how far the whole page was scrolled, so panels remember for themselves when someone goes back.
const places = new Map<string, number>();
const onPage = new Set<() => void>();
let wentBack = 0;
// The earlier page may be drawn just before or just after this runs, so it puts back the panels already there, and later ones see to themselves.
if (typeof window !== "undefined") window.addEventListener("popstate", () => { wentBack = Date.now(); onPage.forEach((putBack) => putBack()); });

/** The part of a panel that scrolls. Its contents size themselves to it (`@2xl:` and so on) unless it is `plain`, which the printed report needs. A checked edge shows there is more below, and it takes keyboard focus only when it can move. */
export function Scroll({ label, children, plain }: { label: string; children: ReactNode; plain?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [moves, setMoves] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const place = `${location.pathname} ${label}`;
    const putBack = () => { el.scrollTop = places.get(place) ?? 0; };
    if (Date.now() - wentBack < 1500) putBack();
    onPage.add(putBack);
    const look = () => {
      const room = el.scrollHeight - el.clientHeight;
      setMoves(room > 1 && getComputedStyle(el).overflowY === "auto");
      el.toggleAttribute("data-below", room - el.scrollTop > 6);
    };
    const moved = () => { places.set(place, el.scrollTop); look(); };
    const size = new ResizeObserver(look);
    size.observe(el);
    size.observe(el.firstElementChild!);
    el.addEventListener("scroll", moved, { passive: true });
    return () => { onPage.delete(putBack); size.disconnect(); el.removeEventListener("scroll", moved); };
  }, [label]);
  return <div ref={ref} className={cx("scrolls", !plain && "@container")} {...(moves && { tabIndex: 0, role: "region", "aria-label": label })}><div>{children}</div></div>;
}
/** Something that stays put, above something that scrolls. */
export const Fit = ({ label, top, plain, children }: { label: string; top?: ReactNode; plain?: boolean; children: ReactNode }) => (
  <div className="one:flex one:min-h-0 one:flex-1 one:flex-col">{top && <div className="relative z-10">{top}</div>}<Scroll label={label} plain={plain}>{children}</Scroll></div>
);

export interface Pane {
  id: string; label: string; count?: number;
  /** A fuller heading than the tab's label. */
  title?: string;
  action?: ReactNode;
  /** Stays in place above the part that scrolls. */
  top?: ReactNode;
  body: ReactNode;
  /** The body arranges its own scrolling. */
  own?: boolean;
  className?: string;
  /** Panes sharing a slot take turns in one place on a big screen. On a phone each is a tab like any other. */
  slot?: string;
}
type Slots = Record<string, { label: string; className?: string }>;

/** A page's sections: side by side on a big screen, tabs to tap or swipe on a phone. `always` keeps them as tabs everywhere. */
export function Panes({ label, panes, always, slots = {}, at: asked, onAt, className }: {
  label: string; panes: Pane[]; always?: boolean; slots?: Slots; at?: string; onAt?: (id: string) => void; className?: string;
}) {
  const base = useId();
  const wide = useWide();
  const root = useRef<HTMLDivElement>(null);
  const finger = useRef<{ x: number; y: number } | null>(null);
  const [mine, setMine] = useState(panes[0].id);
  const [inSlot, setInSlot] = useState<Record<string, string>>({});
  const [turn, setTurn] = useState<"" | "turn-on" | "turn-back">("");
  const has = (id?: string) => panes.some((p) => p.id === id);
  const at = has(asked) ? asked! : has(mine) ? mine : panes[0].id;
  const shownIn = (slot: string) => { const own = panes.filter((p) => p.slot === slot); return own.find((p) => p.id === inSlot[slot])?.id ?? own[0].id; };
  const shows = (p: Pane) => (!wide || always ? p.id === at : p.slot ? shownIn(p.slot) === p.id : true);
  // A tab keeps what was typed in it, so once opened it stays in the page, hidden.
  const open = panes.filter(shows).map((p) => p.id);
  const [seen, setSeen] = useState(open);
  if (open.some((id) => !seen.includes(id))) setSeen([...new Set([...seen, ...open])]);

  const go = (id: string) => {
    const ids = panes.map((p) => p.id), slot = panes.find((p) => p.id === id)?.slot;
    setTurn(ids.indexOf(id) < ids.indexOf(at) ? "turn-back" : "turn-on");
    setMine(id);
    if (slot) setInSlot({ ...inSlot, [slot]: id });
    onAt?.(id);
    // Further down a long tab, the next one should start at its top.
    const top = root.current!.getBoundingClientRect().top;
    if (!wide && top < 0) window.scrollBy({ top, behavior: "instant" });
  };
  const start = (e: TouchEvent) => { finger.current = !wide && e.touches.length === 1 && !slides(e.target as Element, root.current!) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
  const end = (e: TouchEvent) => {
    const from = finger.current, t = e.changedTouches[0];
    finger.current = null;
    const to = from && tabForSwipe(panes.map((p) => p.id), at, { dx: t.clientX - from.x, dy: t.clientY - from.y, startX: from.x, width: window.innerWidth });
    if (to) go(to);
  };

  const pane = (p: Pane) => {
    const tabbed = !wide || always || Boolean(p.slot), title = p.title ?? p.label, named = !tabbed || (!always && title !== p.label);
    return (
      <section key={p.id} id={`${base}${p.id}`} hidden={!shows(p)} {...(tabbed ? { role: "tabpanel", "aria-labelledby": `${base}${p.id}-tab` } : { "aria-label": title })}
        className={cx("min-w-0 one:min-h-0 one:flex-col one:flex", tabbed && "one:flex-1", tabbed && turn, !p.slot && p.className)}>
        {seen.includes(p.id) && <>
          <div className={cx("flex flex-wrap items-center justify-between gap-3", Boolean(named || p.action) && "mb-2.5 min-h-9")}>
            <h2 className={named ? "display bg-ink px-2.5 py-1.5 text-xl text-paper" : "sr-only"}>{title}</h2>
            {p.action && <div className="ml-auto max-w-full">{p.action}</div>}
          </div>
          {p.own ? p.body : <Fit label={title} top={p.top}>{p.body}</Fit>}
        </>}
      </section>
    );
  };
  const placed = new Set<string>();
  return (
    <div ref={root} onTouchStart={start} onTouchEnd={end} onTouchCancel={() => { finger.current = null; }} className="one:flex one:min-h-0 one:flex-1 one:flex-col">
      {(!wide || always) && <Tabs {...{ label, base, at, go }} panes={panes} className="sticky top-0 z-30 -mx-4 mb-4 sm:-mx-6 lg:static lg:mx-0 lg:mb-4 lg:border-2" />}
      <div className={cx("one:min-h-0 one:flex-1", always && "one:flex one:flex-col", className)}>
        {!wide || always ? panes.map(pane) : panes.map((p) => {
          if (!p.slot) return pane(p);
          if (placed.has(p.slot)) return null;
          placed.add(p.slot);
          const own = panes.filter((x) => x.slot === p.slot);
          return (
            <div key={p.slot} className={cx("min-w-0 one:flex one:min-h-0 one:flex-col", slots[p.slot].className)}>
              <Tabs label={slots[p.slot].label} base={base} panes={own} at={shownIn(p.slot)} go={go} className="mb-3 border-2" />
              {own.map(pane)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** True where a sideways finger is already moving something else, such as a wide table. */
function slides(el: Element | null, root: Element) {
  for (; el && el !== root; el = el.parentElement) {
    if (el.matches("input, textarea, select, [data-drag]")) return true;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

function Tabs({ label, base, panes, at, go, className }: { label: string; base: string; panes: Pane[]; at: string; go: (id: string) => void; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  // Keeps the open tab in sight when there are more than fit.
  useLayoutEffect(() => {
    const el = row.current!, tab = el.querySelector<HTMLElement>("[aria-selected=true]");
    if (tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [at]);
  return (
    <div ref={row} role="tablist" aria-label={label} className={cx("tabs relative flex shrink-0 gap-0.5 overflow-x-auto border-y-2 border-ink bg-ink lg:flex-wrap", className)}
      onKeyDown={(e) => {
        const to = tabForKey(panes.map((p) => p.id), at, e.key);
        if (!to) return;
        e.preventDefault();
        go(to);
        document.getElementById(`${base}${to}-tab`)?.focus();
      }}>
      {panes.map((p) => (
        <button key={p.id} type="button" role="tab" id={`${base}${p.id}-tab`} aria-controls={`${base}${p.id}`} aria-selected={p.id === at} tabIndex={p.id === at ? 0 : -1} onClick={() => go(p.id)}
          className={cx("min-h-11 flex-auto px-3.5 font-semibold whitespace-nowrap -outline-offset-4 lg:min-h-10", p.id === at ? "on-ink text-paper" : "bg-panel hover:bg-shade")}>
          {p.label}{p.count !== undefined && <span className="data ml-2 font-normal">{p.count}</span>}
        </button>
      ))}
    </div>
  );
}
