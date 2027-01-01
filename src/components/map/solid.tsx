"use client";

import { ArrowDownToLine, Grid3x3, Maximize, Minus, Move, Plus, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { resolvePositions } from "@/lib/layout";
import { fit, keepNear, nextOver, packCamera, readCamera, slide, STAND, START, TILT, turn, zoomAt, type Camera, type Way } from "@/lib/map-3d";
import { keyOf, type TreeNode } from "@/lib/hierarchy";
import type { MapSettings } from "@/lib/types";
import { useWorkspace } from "../app/workspace-provider";
import { useComposer } from "../forms/composer";
import { Button, cx, IconButton } from "../ui";
import type { MapModel } from "./model";
import { Scene, type Block, type Line } from "./scene";

export interface Solids { show: (keys: string[]) => void }
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const GLIDE = 300;

/** The Year Map as solid blocks. It shows the Canvas's own arrangement, so moving things stays there. */
export function SolidMap({ model, selected, onSelect, saveSettings, toggle, phone, ref }: {
  phone: boolean; model: MapModel; selected: string | null; onSelect: (k: string | null) => void;
  saveSettings: (p: Partial<MapSettings>) => void; toggle: (n: TreeNode) => void; ref: Ref<Solids>;
}) {
  const { ws } = useWorkspace();
  const c = useComposer();
  const s = ws.profile.map_settings, grid = s.showGrid !== false;
  const [moving, setMoving] = useState(false), [flat, setFlat] = useState(false), [at, setAt] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), probe = useRef<HTMLSpanElement>(null), tag = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene>(null), cam = useRef<Camera>({ x: 0, z: 0, zoom: 1, ...START });
  const look = useRef({ chosen: selected, over: null as string | null, at: null as string | null, grid });
  /** True while the whole plan is being shown, so that turning it keeps it all in view. */
  const whole = useRef(false);
  const frame = useRef(0), glide = useRef<{ from: Camera; to: Camera; t: number } | null>(null), saving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [opened] = useState(() => readCamera(phone ? s.phoneCamera : s.camera)); // only read once, like the Canvas's own view

  const { blocks, lines } = useMemo(() => {
    const spot = resolvePositions(model.all, s.year), known = new Set(["year", ...model.visible.map((n) => n.key)]);
    const inside = (k: string) => (model.kids.get(k) ?? []).filter((n) => !model.archived.has(n.key)).length;
    const level = (n: TreeNode) => { let i = 1; for (let k = n.parent; k && k !== "year" && i < 50; k = model.byKey.get(k)?.parent ?? null) i++; return i; };
    const place = (k: string) => ({ x: spot.get(k)!.x, z: spot.get(k)!.y });
    const blocks: Block[] = [
      { key: "year", type: "year", ...place("year"), ...STAND.year, title: "2027", label: "Centre of the map", meta: "", color: "", percent: null, done: false, dim: false, level: 0, inside: inside("year"), folded: Boolean(s.yearCollapsed) },
      ...model.visible.map((n): Block => ({ key: n.key, type: n.ref.type, ...place(n.key), ...STAND[n.ref.type], ...model.describe(n), color: model.color(n), dim: !model.matches(n), level: level(n), inside: inside(n.key), folded: n.entity.map_collapsed })),
    ];
    const lines: Line[] = [
      ...model.visible.filter((n) => n.parent && known.has(n.parent)).map((n) => ({ from: n.parent!, to: n.key, color: model.color(n), related: false, dim: !model.matches(n) })),
      ...ws.map_links.map((l) => ({ from: keyOf({ type: l.source_type, id: l.source_id }), to: keyOf({ type: l.target_type, id: l.target_id }), color: "#171717", related: true, dim: model.filtering })).filter((l) => known.has(l.from) && known.has(l.to)),
    ];
    return { blocks, lines };
  }, [model, s.year, s.yearCollapsed, ws.map_links]);

  /* One picture is drawn when something has changed, and none while nothing has. */
  const paint = useCallback(() => {
    if (frame.current) return;
    const step = (now: number) => {
      frame.current = 0;
      const sc = scene.current, g = glide.current;
      if (!sc?.size.w) return;
      if (g) {
        const k = Math.min(1, (now - g.t) / GLIDE), e = 1 - (1 - k) ** 3, part = (a: number, b: number) => a + (b - a) * e;
        const swing = Math.atan2(Math.sin(g.to.yaw - g.from.yaw), Math.cos(g.to.yaw - g.from.yaw));
        cam.current = k === 1 ? g.to : { x: part(g.from.x, g.to.x), z: part(g.from.z, g.to.z), yaw: g.from.yaw + swing * e, pitch: part(g.from.pitch, g.to.pitch), zoom: Math.exp(part(Math.log(g.from.zoom), Math.log(g.to.zoom))) };
        if (k === 1) glide.current = null;
      }
      const more = sc.draw(cam.current, look.current, now);
      const crown = look.current.chosen ? sc.crown(look.current.chosen) : null, t = tag.current;
      if (t) {
        t.style.visibility = crown && crown.x > 0 && crown.x < sc.size.w && crown.y > 0 && crown.y < sc.size.h ? "visible" : "hidden";
        if (crown) t.style.transform = `translate(${Math.round(crown.x)}px, ${Math.round(Math.max(44, crown.y - 8))}px) translate(-50%, -100%)`;
      }
      if (more || glide.current) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  const save = useCallback(() => {
    clearTimeout(saving.current);
    saving.current = setTimeout(() => saveSettings({ [phone ? "phoneCamera" : "camera"]: packCamera(glide.current?.to ?? cam.current) }), 700);
  }, [saveSettings, phone]);
  const go = useCallback((to: Camera, smooth = false) => {
    const sc = scene.current;
    if (!sc) return;
    const next = keepNear(to, sc.blocks);
    whole.current = false;
    if (smooth && !still()) glide.current = { from: cam.current, to: next, t: performance.now() };
    else { glide.current = null; cam.current = next; }
    setFlat(next.pitch > 1.4);
    paint(); save();
  }, [paint, save]);
  /** Where the view is heading, so quick presses add up. */
  const heading = () => glide.current?.to ?? cam.current;

  const data = useRef({ blocks, lines });
  useEffect(() => {
    data.current = { blocks, lines };
    scene.current?.set(blocks, lines, performance.now());
    paint();
  }, [blocks, lines, paint]);
  useEffect(() => { look.current = { ...look.current, chosen: selected, at, grid }; paint(); }, [selected, at, grid, paint]);

  useEffect(() => {
    const el = box.current!, sc = new Scene(canvas.current!, probe.current!, still);
    scene.current = sc;
    sc.refresh(); sc.set(data.current.blocks, data.current.lines, performance.now());
    let ready = false;
    const size = new ResizeObserver(() => {
      sc.resize(el.clientWidth, el.clientHeight);
      if (!sc.size.w) return;
      if (!ready) { ready = true; whole.current = !opened; cam.current = opened ? keepNear(opened, sc.blocks) : fit(cam.current, sc.size, sc.blocks); setFlat(cam.current.pitch > 1.4); }
      // Drawn at once: resizing wipes the canvas, and waiting a moment would flash.
      cancelAnimationFrame(frame.current); frame.current = 0;
      sc.draw(cam.current, look.current, performance.now()); paint();
    });
    size.observe(el);
    const again = () => { sc.refresh(); paint(); };
    void document.fonts.ready.then(again);
    const dark = window.matchMedia("(prefers-color-scheme: dark)"), theme = new MutationObserver(again);
    dark.addEventListener("change", again);
    theme.observe(document.documentElement, { attributes: true });
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect(), by = e.deltaMode ? e.deltaY * 30 : e.deltaY;
      if (e.shiftKey) go(slide(heading(), sc.size, -(e.deltaX || by), 0));
      else go(zoomAt(heading(), sc.size, Math.exp(-Math.max(-240, Math.min(240, by)) / (e.ctrlKey ? 120 : 500)), { x: e.clientX - b.left, y: e.clientY - b.top }));
    };
    const cv = canvas.current!;
    cv.addEventListener("wheel", wheel, { passive: false });
    return () => { size.disconnect(); theme.disconnect(); dark.removeEventListener("change", again); cv.removeEventListener("wheel", wheel); cancelAnimationFrame(frame.current); frame.current = 0; clearTimeout(saving.current); scene.current = null; };
  }, [go, opened, paint]);

  const show = useCallback((keys?: string[]) => {
    const sc = scene.current;
    if (!sc) return;
    const want = keys ? sc.blocks.filter((b) => keys.includes(b.key)) : sc.blocks;
    if (want.length) go(fit(heading(), sc.size, want, undefined, keys ? 1.1 : 1), true);
    whole.current = !keys;
  }, [go]);
  useImperativeHandle(ref, () => ({ show }), [show]);

  const face = (to: Camera) => {
    const sc = scene.current!, all = whole.current;
    go(all ? fit(to, sc.size, sc.blocks) : to, true);
    whole.current = all;
  };

  /** Opens a block, sliding it out from under the details if they would cover it. */
  const open = (key: string | null) => {
    onSelect(key); setAt(key);
    const sc = scene.current, p = key && sc?.crown(key);
    if (!sc || !p) return;
    const wide = window.matchMedia("(min-width: 640px)").matches, w = wide ? sc.size.w - 384 : sc.size.w, h = wide ? sc.size.h : sc.size.h * 0.3;
    const hidden = p.x < 60 || p.x > w - 110 || p.y < 50 || p.y > h - 30;
    if (hidden) go(slide(heading(), sc.size, w / 2 - p.x, h * 0.6 - p.y), true);
  };

  /* One finger or the mouse turns the map; two fingers, Shift or the right button move it. */
  const fingers = useRef(new Map<number, { x: number; y: number }>()), far = useRef(0);
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1) return;
    if (!fingers.current.size) far.current = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const spotOf = (e: PointerEvent<HTMLCanvasElement>) => { const b = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const sc = scene.current, was = fingers.current.get(e.pointerId);
    if (!sc) return;
    if (!was) {
      if (e.pointerType !== "mouse") return;
      const over = sc.pick(spotOf(e));
      if (over !== look.current.over) { look.current.over = over; e.currentTarget.style.cursor = over ? "pointer" : ""; paint(); }
      return;
    }
    const dx = e.clientX - was.x, dy = e.clientY - was.y, other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    far.current += Math.hypot(dx, dy);
    if (far.current < 6) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (other) {
      const b = e.currentTarget.getBoundingClientRect(), gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      const moved = slide(cam.current, sc.size, dx / 2, dy / 2);
      go(zoomAt(moved, sc.size, gap({ x: e.clientX, y: e.clientY }) / gap(was), { x: (e.clientX + other.x) / 2 - b.left, y: (e.clientY + other.y) / 2 - b.top }));
    } else if (moving !== (e.shiftKey || (e.buttons & 2) > 0)) go(slide(cam.current, sc.size, dx, dy));
    else go(turn(cam.current, -dx * 0.007, dy * 0.006));
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!fingers.current.delete(e.pointerId) || fingers.current.size || e.type !== "pointerup") return;
    if (far.current < 6 && e.button === 0) open(scene.current?.pick(spotOf(e)) ?? null);
  };

  const fold = (key: string) => {
    if (key === "year") return saveSettings({ yearCollapsed: !s.yearCollapsed });
    const n = model.byKey.get(key);
    if (n) toggle(n);
  };
  const keys = (e: KeyboardEvent) => {
    const sc = scene.current;
    if (!sc || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, zoom = (by: number) => go(zoomAt(heading(), sc.size, by), true);
    if (k.startsWith("Arrow") && e.shiftKey) go(turn(heading(), k === "ArrowLeft" ? 0.2 : k === "ArrowRight" ? -0.2 : 0, k === "ArrowUp" ? 0.12 : k === "ArrowDown" ? -0.12 : 0), true);
    else if (k.startsWith("Arrow")) {
      const spots = sc.spots(), here = spots.find((p) => p.key === at), to = here ? nextOver(here, spots.filter((p) => p.key !== at), k as Way) : spots.find((p) => p.key === "year")?.key ?? spots[0]?.key ?? "year";
      if (to) {
        setAt(to);
        const p = spots.find((q) => q.key === to);
        if (!p) show([to]);
        else if (p.x < 90 || p.x > sc.size.w - 90 || p.y < 70 || p.y > sc.size.h - 60) go(slide(heading(), sc.size, (sc.size.w / 2 - p.x) * 0.7, (sc.size.h / 2 - p.y) * 0.7), true);
      }
    }
    else if (k === "Enter" || k === " ") { if (at) open(at); }
    else if (k === "+" || k === "=") zoom(1.3);
    else if (k === "-") zoom(1 / 1.3);
    else if (k === "0" || k === "Home") show();
    else if (k === "Escape") { onSelect(null); setAt(null); }
    else if ((k === "Delete" || k === "Backspace") && selected && selected !== "year") c.remove(model.byKey.get(selected)!.ref, () => onSelect(null));
    else return;
    e.preventDefault();
  };

  const say = (b: Block) => [`${b.label}: ${b.title}`, b.meta, b.done && "complete", b.inside && `${b.inside} inside${b.folded ? ", folded away" : ""}`].filter(Boolean).join(", ");
  const here = blocks.find((b) => b.key === at), chosen = blocks.find((b) => b.key === selected);
  return (
    <div ref={box} className="relative h-full overflow-hidden bg-paper">
      <span ref={probe} aria-hidden className="hidden" />
      <canvas ref={canvas} tabIndex={0} role="application" aria-roledescription="3D map" aria-label="The Year Map in 3D. Arrow keys step between blocks and Enter opens one. Shift with an arrow turns the map, plus and minus zoom, 0 shows everything. List has the same plan as an outline."
        className={cx("absolute inset-0 size-full touch-none -outline-offset-4 select-none", moving ? "cursor-move" : "cursor-grab active:cursor-grabbing")}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
        onPointerLeave={() => { if (look.current.over) { look.current.over = null; paint(); } }} onContextMenu={(e) => e.preventDefault()} onKeyDown={keys} onBlur={() => setAt(null)} />
      <p className="sr-only" aria-live="polite">{here && say(here)}</p>
      {chosen && (
        <div ref={tag} className="pointer-events-none invisible absolute top-0 left-0 z-10 flex max-w-64 items-stretch border-2 border-ink bg-accent text-coal">
          <span className="truncate px-2 py-1 font-semibold">{chosen.title}</span>
          {chosen.inside > 0 && <button type="button" className="data pointer-events-auto flex min-h-8 shrink-0 items-center gap-1 border-l-2 border-ink bg-field px-2 text-ink hover:bg-ink hover:text-paper" aria-expanded={!chosen.folded}
            aria-label={`${chosen.folded ? "Expand" : "Collapse"} ${chosen.title}, ${chosen.inside} inside`} onClick={() => fold(chosen.key)}>{chosen.folded ? <Plus className="size-4" /> : <Minus className="size-4" />}{chosen.inside}</button>}
        </div>
      )}
      <div className="absolute top-3 left-3 z-10 grid border-2 border-ink bg-panel short:grid-cols-2 [@media(max-height:30rem)]:grid-cols-8!" role="toolbar" aria-label="3D map controls">
        <IconButton label="Zoom in" onClick={() => go(zoomAt(heading(), scene.current!.size, 1.3), true)}><ZoomIn className="size-5" /></IconButton>
        <IconButton label="Zoom out" onClick={() => go(zoomAt(heading(), scene.current!.size, 1 / 1.3), true)}><ZoomOut className="size-5" /></IconButton>
        <IconButton label="Fit to screen" onClick={() => show()}><Maximize className="size-5" /></IconButton>
        <IconButton label="Turn left" onClick={() => face(turn(heading(), Math.PI / 4, 0))}><RotateCw className="size-5" /></IconButton>
        <IconButton label="Turn right" onClick={() => face(turn(heading(), -Math.PI / 4, 0))}><RotateCcw className="size-5" /></IconButton>
        <IconButton label="Look from above" aria-pressed={flat} className={cx(flat && "bg-accent text-coal")} onClick={() => face({ ...heading(), ...(flat ? START : { yaw: 0, pitch: TILT.top }) })}><ArrowDownToLine className="size-5" /></IconButton>
        <IconButton label="Drag to move, not turn" aria-pressed={moving} className={cx(moving && "bg-accent text-coal")} onClick={() => setMoving(!moving)}><Move className="size-5" /></IconButton>
        <IconButton label={grid ? "Hide grid" : "Show grid"} aria-pressed={grid} onClick={() => saveSettings({ showGrid: !grid })}><Grid3x3 className="size-5" /></IconButton>
      </div>
      {!model.all.length ? (
        <div className="panel absolute bottom-6 left-1/2 z-10 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 p-5">
          <h2 className="display text-2xl">Add your first branch</h2>
          <p className="mt-1">Start with a part of life you want to work on. It stands here as soon as you save it.</p>
          <Button className="mt-4" onClick={() => c.create("category", "year")}>Add category</Button>
        </div>
      ) : !selected && <p className="pointer-events-none absolute [@media(max-height:30rem)]:hidden bottom-3 left-3 max-w-[calc(100%-1.5rem)] border-2 border-ink bg-panel px-2 py-1 text-sm">
        <span className="pointer-coarse:hidden">Drag to {moving ? "move" : "turn"}, Shift and drag to {moving ? "turn" : "move"}, scroll to zoom.</span>
        <span className="hidden pointer-coarse:inline">Drag to {moving ? "move" : "turn"}. Use two fingers to move and zoom.</span> Goals are built up to their percentage.</p>}
    </div>
  );
}
