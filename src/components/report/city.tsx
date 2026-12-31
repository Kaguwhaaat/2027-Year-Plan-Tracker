"use client";

import { useEffect, useRef } from "react";
import type { Tower } from "@/lib/city";
import { BPM } from "@/lib/score";
import { cx } from "../ui";

export interface View { /** Where the turn starts, in radians. */ angle: number; /** 0 looks along the street, 1.5 straight down. */ pitch: number; distance: number; /** Moves the city across and down the frame, as a share of its size. */ x?: number; y?: number }
interface Props { plan: Tower[]; label: string; view: View; ink: string; lit: string; width?: number; height?: number; moving?: boolean; still?: boolean; className?: string }

const FRAME = 1000 / 12; // twelve frames a second: stop-motion, and light work for a phone
const TALLEST = 4;
/** Ordered dithering: turns greys into the coarse dots of a photocopy. */
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A canvas can't use `var(--name)`, so look up what it stands for here. */
const resolve = (color: string, at: Element) => (color.startsWith("var(") ? getComputedStyle(at).getPropertyValue(color.slice(4, -1)).trim() : color);

/** The period as a concrete city, drawn in two colours. Heights are the recorded counts; nothing else is implied by it. */
export function City({ plan, label, view, ink, lit, width = 480, height = 360, moving, still, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const calm = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !moving) draw(ctx, plan, view, ink, lit, calm ? null : Math.max(3, clock.current)); // paused: at least finish building
    if (calm || !moving) return;
    let frame = 0, last = performance.now(), wait = FRAME;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < wait) return;
      clock.current += Math.min(0.25, (now - last) / 1000);
      last = now;
      const began = performance.now();
      draw(ctx, plan, view, ink, lit, clock.current);
      wait = Math.max(FRAME, (performance.now() - began) * 4); // a slow device draws less often, so its buttons stay quick
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [plan, view, ink, lit, moving, still]);
  return <canvas ref={ref} width={width} height={height} role="img" aria-label={label} className={cx("[image-rendering:pixelated]", className)} />;
}

type P3 = [number, number, number];
/** `t` is seconds since the slide began; null draws the finished city, standing still. */
function draw(ctx: CanvasRenderingContext2D, plan: Tower[], view: View, ink: string, lit: string, t: number | null) {
  const { width: W, height: H } = ctx.canvas;
  const cols = plan.length > 31 ? 9 : 7, rows = Math.ceil(plan.length / cols);
  const top = Math.max(1, ...plan.map((p) => p.value ?? 0));
  const a = view.angle + (t ?? 0) * 0.14, cos = Math.cos(a), sin = Math.sin(a), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const beat = t === null ? 1 : ((t * BPM) / 60) % 1;
  const zoom = H * 1.35 * (t === null ? 1 : 1 + 0.025 * Math.exp(-7 * beat));
  const ox = W * (0.5 + (view.x ?? 0)), oy = H * (0.62 + (view.y ?? 0));
  const eye: P3 = [-view.distance * cp * sin, view.distance * sp, -view.distance * cp * cos];
  const project = ([x, y, z]: P3): [number, number] => {
    const x1 = x * cos - z * sin, z1 = x * sin + z * cos;
    const s = zoom / Math.max(0.5, view.distance + z1 * cp - y * sp);
    return [ox + x1 * s, oy - (y * cp + z1 * sp) * s];
  };
  const shape = (pts: P3[], fill: string | CanvasGradient) => {
    ctx.beginPath();
    pts.forEach((p, i) => { const [x, y] = project(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.clearRect(0, 0, W, H);

  // The site grid, which runs on past the last plot.
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const gx = cols / 2 + 3, gz = rows / 2 + 3;
  for (let x = -gx; x <= gx; x++) { ctx.moveTo(...project([x, 0, -gz])); ctx.lineTo(...project([x, 0, gz])); }
  for (let z = -gz; z <= gz; z++) { ctx.moveTo(...project([-gx, 0, z])); ctx.lineTo(...project([gx, 0, z])); }
  ctx.stroke();

  const block = (cx: number, cz: number, r: number, y0: number, y1: number) => {
    const wall = (p: P3, q: P3, light: number) => {
      const g = ctx.createLinearGradient(...project([p[0], y1, p[2]]), ...project([p[0], y0, p[2]]));
      g.addColorStop(0, `hsl(0 0% ${light}%)`);
      g.addColorStop(1, `hsl(0 0% ${Math.max(4, light - 34)}%)`);
      shape([[p[0], y0, p[2]], [q[0], y0, q[2]], [q[0], y1, q[2]], [p[0], y1, p[2]]], g);
      // Ribbon windows, set back from the corners.
      const mix = (k: number): [number, number] => [p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k];
      const [l, n] = [mix(0.14), mix(0.86)];
      for (let y = y0 + 0.14; y + 0.12 < y1; y += 0.25) shape([[l[0], y, l[1]], [n[0], y, n[1]], [n[0], y + 0.1, n[1]], [l[0], y + 0.1, l[1]]], "#000");
    };
    if (eye[0] > cx + r) wall([cx + r, 0, cz - r], [cx + r, 0, cz + r], 88);
    if (eye[0] < cx - r) wall([cx - r, 0, cz - r], [cx - r, 0, cz + r], 46);
    if (eye[2] > cz + r) wall([cx - r, 0, cz + r], [cx + r, 0, cz + r], 34);
    if (eye[2] < cz - r) wall([cx - r, 0, cz - r], [cx + r, 0, cz - r], 66);
    if (eye[1] > y1) shape([[cx - r, y1, cz - r], [cx + r, y1, cz - r], [cx + r, y1, cz + r], [cx - r, y1, cz + r]], "#f4f4f4");
  };
  plan.map((p, i) => ({ v: p.value, i, x: (i % cols) - (cols - 1) / 2, z: (rows - 1) / 2 - Math.floor(i / cols) }))
    .sort((p, q) => Math.hypot(q.x - eye[0], q.z - eye[2]) - Math.hypot(p.x - eye[0], p.z - eye[2]))
    .forEach(({ v, i, x, z }) => {
      if (v === null) return;
      // Each tower goes up in four jerks, one after another.
      const up = t === null ? 1 : Math.ceil(Math.max(0, Math.min(1, (t - 0.15 - (i / plan.length) * 1.6) / 0.35)) * 4) / 4;
      const h = Math.max(0.05, (v / top) * TALLEST * up);
      const cap = h > TALLEST * 0.55; // tall ones carry an overhanging top
      block(x, z, 0.36, 0, cap ? h * 0.8 : h);
      if (cap) block(x, z, 0.46, h * 0.8, h);
    });

  const image = ctx.getImageData(0, 0, W, H), d = image.data, dark = rgb(resolve(ink, ctx.canvas)), light = rgb(resolve(lit, ctx.canvas));
  for (let i = 0, n = 0; i < d.length; i += 4, n++) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    const c = d[i] / 4 > BAYER[(Math.floor(n / W) % 8) * 8 + ((n % W) % 8)] ? light : dark;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}
