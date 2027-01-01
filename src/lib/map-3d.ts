import type { NodeType } from "./types";

/** The Year Map stood up in 3D. x and z are the Canvas's own x and y, so both views are the same plan; y is up. */
export interface Camera { x: number; z: number; /** Turn, in radians. */ yaw: number; /** Tilt: small is from the side, a quarter turn is from above. */ pitch: number; /** Pixels for one unit at the point looked at. */ zoom: number }
export interface Size { w: number; h: number }
export interface Solid { key: string; x: number; z: number; w: number; d: number; h: number }
export interface Spot { x: number; y: number }

/** Each level stands lower than the one it hangs from. */
export const STAND: Record<NodeType | "year", { w: number; d: number; h: number }> = {
  year: { w: 240, d: 104, h: 190 }, category: { w: 230, d: 76, h: 130 }, goal: { w: 230, d: 80, h: 84 },
  milestone: { w: 230, d: 72, h: 44 }, task: { w: 230, d: 66, h: 20 }, habit: { w: 230, d: 66, h: 20 },
};
/** How strong the perspective is: the eye's distance, in pixels. */
const EYE = 1500;
const NEAR = 60;
export const TILT = { low: 0.42, start: 0.86, top: 1.55 };
export const ZOOM = { min: 0.006, max: 2.2 };
export const START = { yaw: -0.5, pitch: TILT.start };
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

const away = (c: Camera) => EYE / c.zoom;
/** Where the eye is, looking straight down on the map. */
export const eye = (c: Camera) => ({ x: c.x + away(c) * Math.cos(c.pitch) * Math.sin(c.yaw), z: c.z + away(c) * Math.cos(c.pitch) * Math.cos(c.yaw) });

/** A point on screen, or null when it is beside or behind the eye. */
export function project(c: Camera, s: Size, x: number, y: number, z: number): (Spot & { scale: number }) | null {
  const dx = x - c.x, dz = z - c.z, cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
  const near = dx * sin + dz * cos;
  const depth = away(c) - near * Math.cos(c.pitch) - y * Math.sin(c.pitch);
  if (depth < NEAR) return null;
  const scale = EYE / depth;
  return { x: s.w / 2 + (dx * cos - dz * sin) * scale, y: s.h / 2 + (near * Math.sin(c.pitch) - y * Math.cos(c.pitch)) * scale, scale };
}
/** The ground under a point on screen, or null above the horizon. */
export function ground(c: Camera, s: Size, at: Spot): { x: number; z: number } | null {
  const v = at.y - s.h / 2, under = EYE * Math.sin(c.pitch) + v * Math.cos(c.pitch);
  if (under < EYE * 0.05) return null;
  const near = (v * away(c)) / under, side = ((at.x - s.w / 2) * (away(c) - near * Math.cos(c.pitch))) / EYE;
  const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
  return { x: c.x + side * cos + near * sin, z: c.z - side * sin + near * cos };
}

export const turn = (c: Camera, yaw: number, pitch: number): Camera => ({ ...c, yaw: Math.atan2(Math.sin(c.yaw + yaw), Math.cos(c.yaw + yaw)), pitch: clamp(c.pitch + pitch, TILT.low, TILT.top) });
/** Slides the map by so many pixels. */
export function slide(c: Camera, s: Size, dx: number, dy: number): Camera {
  const a = ground(c, s, { x: s.w / 2, y: s.h / 2 }), b = ground(c, s, { x: s.w / 2 + dx, y: s.h / 2 + dy });
  return a && b ? { ...c, x: c.x + a.x - b.x, z: c.z + a.z - b.z } : c;
}
/** Zooms, keeping the ground under `at` where it is. */
export function zoomAt(c: Camera, s: Size, by: number, at: Spot = { x: s.w / 2, y: s.h / 2 }): Camera {
  const next = { ...c, zoom: clamp(c.zoom * by, ZOOM.min, ZOOM.max) };
  const a = ground(c, s, at), b = ground(next, s, at);
  return a && b ? { ...next, x: c.x + a.x - b.x, z: c.z + a.z - b.z } : next;
}
/** Keeps the point looked at on the plan, or a little way off it, so nobody gets lost in empty ground. */
export function keepNear(c: Camera, all: Solid[]): Camera {
  if (!all.length) return c;
  const e = edges(all), spare = 140 / c.zoom;
  return { ...c, x: clamp(c.x, e.x0 - spare, e.x1 + spare), z: clamp(c.z, e.z0 - spare, e.z1 + spare) };
}
export function edges(all: Solid[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of all) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.d); }
  return { x0, x1, z0, z1 };
}

/** The view that shows all of these blocks, from the direction already faced. `pad` is room to leave on each side. */
export function fit(c: Camera, s: Size, all: Solid[], pad = { l: 70, r: 40, t: 50, b: 50 }, most = 1): Camera {
  if (!all.length) return { ...c, x: 0, z: 0, zoom: Math.min(most, 0.8) };
  const e = edges(all), w = Math.max(80, s.w - pad.l - pad.r), h = Math.max(80, s.h - pad.t - pad.b);
  const corners = all.flatMap((o) => [o.x, o.x + o.w].flatMap((x) => [o.z, o.z + o.d].flatMap((z) => [0, o.h].map((y) => [x, y, z] as const))));
  const cover = (cam: Camera) => {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const [x, y, z] of corners) {
      const p = project(cam, s, x, y, z);
      if (!p) return null;
      l = Math.min(l, p.x); r = Math.max(r, p.x); t = Math.min(t, p.y); b = Math.max(b, p.y);
    }
    return { l, r, t, b };
  };
  // At one zoom: centre the blocks, then see whether they fit.
  const tryAt = (zoom: number): { cam: Camera; fits: boolean } => {
    let cam: Camera = { ...c, x: (e.x0 + e.x1) / 2, z: (e.z0 + e.z1) / 2, zoom };
    for (let i = 0; i < 4; i++) {
      const on = cover(cam);
      if (!on) return { cam, fits: false };
      cam = slide(cam, s, pad.l + w / 2 - (on.l + on.r) / 2, pad.t + h / 2 - (on.t + on.b) / 2);
    }
    const on = cover(cam);
    return { cam, fits: Boolean(on && on.l >= pad.l - 2 && on.r <= pad.l + w + 2 && on.t >= pad.t - 2 && on.b <= pad.t + h + 2) };
  };
  const biggest = tryAt(most);
  if (biggest.fits) return biggest.cam;
  let low = Math.log(ZOOM.min), high = Math.log(most), best = tryAt(ZOOM.min).cam;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2, got = tryAt(Math.exp(mid));
    if (got.fits) { low = mid; best = got.cam; } else high = mid;
  }
  return best;
}

/** True when `a` could hide part of `b` from the eye. Blocks stand on the same ground, so only their footprints matter. */
export function hides(a: Solid, b: Solid, e: { x: number; z: number }): boolean {
  let apart = false;
  for (const [a0, a1, b0, b1, at] of [[a.x, a.x + a.w, b.x, b.x + b.w, e.x], [a.z, a.z + a.d, b.z, b.z + b.d, e.z]]) {
    if (a1 <= b0) { apart = true; if (at >= a1) return false; }
    else if (b1 <= a0) { apart = true; if (at <= a0) return false; }
  }
  if (apart) return true;
  const far = (o: Solid) => Math.hypot(o.x + o.w / 2 - e.x, o.z + o.d / 2 - e.z);
  return far(a) < far(b) || (far(a) === far(b) && a.key > b.key); // someone has put one on top of the other
}
/** The order to draw in, furthest first. `box` is what each covers on screen; only blocks that overlap there need comparing. */
export function drawOrder<T extends Solid>(list: { o: T; box: [number, number, number, number] }[], e: { x: number; z: number }): T[] {
  const far = (o: Solid) => Math.hypot(o.x + o.w / 2 - e.x, o.z + o.d / 2 - e.z);
  const all = [...list].sort((a, b) => a.box[0] - b.box[0]);
  const behind = new Map<T, T[]>(all.map(({ o }) => [o, []]));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j].box[0] < all[i].box[2]; j++) {
    const a = all[i], b = all[j];
    if (a.box[1] >= b.box[3] || b.box[1] >= a.box[3]) continue;
    if (hides(a.o, b.o, e)) behind.get(a.o)!.push(b.o);
    else if (hides(b.o, a.o, e)) behind.get(b.o)!.push(a.o);
  }
  const out: T[] = [], seen = new Set<T>();
  const visit = (o: T) => { if (seen.has(o)) return; seen.add(o); behind.get(o)!.forEach(visit); out.push(o); };
  for (const { o } of all.sort((a, b) => far(b.o) - far(a.o))) visit(o);
  return out;
}

export type Way = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";
/** The nearest block that way on screen, for the arrow keys. */
export function nextOver(from: Spot, others: (Spot & { key: string })[], way: Way): string | null {
  const side = way === "ArrowLeft" || way === "ArrowRight", sign = way === "ArrowRight" || way === "ArrowDown" ? 1 : -1;
  let best: string | null = null, least = Infinity;
  for (const o of others) {
    const along = (side ? o.x - from.x : o.y - from.y) * sign, across = Math.abs(side ? o.y - from.y : o.x - from.x);
    if (along < 1 || across > along * 3) continue;
    if (along + across * 2 < least) { least = along + across * 2; best = o.key; }
  }
  return best;
}

/** A saved view, if it can be trusted. */
export function readCamera(v: unknown): Camera | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Camera;
  if (![c.x, c.z, c.yaw, c.pitch, c.zoom].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return { x: c.x, z: c.z, yaw: c.yaw, pitch: clamp(c.pitch, TILT.low, TILT.top), zoom: clamp(c.zoom, ZOOM.min, ZOOM.max) };
}
/** Short enough to save with the other map settings. */
export const packCamera = (c: Camera): Camera => ({ x: Math.round(c.x), z: Math.round(c.z), yaw: +c.yaw.toFixed(3), pitch: +c.pitch.toFixed(3), zoom: +c.zoom.toFixed(4) });
