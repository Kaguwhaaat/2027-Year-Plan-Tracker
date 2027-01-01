import { drawOrder, edges, eye, project, type Camera, type Size, type Solid, type Spot } from "@/lib/map-3d";
import type { NodeType } from "@/lib/types";
import { hue, inkOn } from "@/lib/theme";

export interface Block extends Solid {
  type: NodeType | "year"; title: string; label: string; meta: string; color: string;
  percent: number | null; done: boolean; dim: boolean; level: number;
  /** How many things are inside, and whether they are folded away. */
  inside: number; folded: boolean;
}
export interface Line { from: string; to: string; color: string; related: boolean; dim: boolean }
export interface Look { chosen: string | null; over: string | null; at: string | null; grid: boolean }
type Face = Spot[];
interface Drawn { o: Block; faces: Face[]; box: [number, number, number, number]; top: (Spot & { scale: number })[] }

const RISE = 420, STAGGER = 90;
/** Below this many pixels for one unit, writing on a block is too small to read and the main names float instead. */
const LEGIBLE = 0.5;
const INK = { year: "#FFFFFF" };

/** Draws the blocks on a canvas. It knows nothing about React or the plan: it is handed blocks, lines and a camera. */
export class Scene {
  size: Size = { w: 0, h: 0 };
  blocks: Block[] = [];
  private lines: Line[] = [];
  private byKey = new Map<string, Block>();
  private born = new Map<string, number>();
  private drawn: Drawn[] = [];
  private paints = new Map<string, string>();
  private wraps = new Map<string, string[]>();
  private fonts = { display: "Impact", sans: "sans-serif", mono: "monospace" };
  private g: CanvasRenderingContext2D;
  constructor(private canvas: HTMLCanvasElement, private probe: HTMLElement, private still: () => boolean) { this.g = canvas.getContext("2d")!; }

  resize(w: number, h: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.size = { w, h };
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  /** Colours and fonts come from the page, so every scheme and mode works here too. */
  refresh() {
    this.paints.clear(); this.wraps.clear();
    const family = (v: string) => { this.probe.style.fontFamily = `var(${v})`; return getComputedStyle(this.probe).fontFamily; };
    this.fonts = { display: family("--font-display"), sans: family("--font-sans"), mono: family("--font-mono") };
  }
  private paint(css: string) {
    let v = this.paints.get(css);
    if (!v) { this.probe.style.color = ""; this.probe.style.color = css; v = getComputedStyle(this.probe).color; this.paints.set(css, v); }
    return v;
  }
  /** Blocks that weren't there before rise out of the ground, level by level. */
  set(blocks: Block[], lines: Line[], now: number) {
    const first = !this.blocks.length, fresh = blocks.filter((b) => !this.byKey.has(b.key)), least = Math.min(...fresh.map((b) => b.level));
    for (const b of fresh) this.born.set(b.key, this.still() ? -Infinity : now + (first ? 120 : 0) + (b.level - least) * STAGGER);
    this.blocks = blocks; this.lines = lines;
    this.byKey = new Map(blocks.map((b) => [b.key, b]));
    for (const k of this.born.keys()) if (!this.byKey.has(k)) this.born.delete(k);
  }
  get(key: string) { return this.byKey.get(key); }
  private grown(b: Block, now: number) { return Math.min(1, Math.max(0, Math.ceil(((now - (this.born.get(b.key) ?? -Infinity)) / RISE) * 6) / 6)); }

  /** Draws one picture. Returns true while blocks are still rising and another is needed. */
  draw(cam: Camera, look: Look, now: number): boolean {
    const { g, size } = this;
    g.clearRect(0, 0, size.w, size.h);
    if (look.grid) this.grid(cam);
    g.lineCap = "butt"; g.lineJoin = "miter";
    for (const l of this.lines) this.road(cam, l, now);
    g.globalAlpha = 1; g.setLineDash([]);

    const from = eye(cam), list: Drawn[] = [];
    let rising = false;
    for (const o of this.blocks) {
      const up = this.grown(o, now);
      if (up < 1) rising = true;
      if (up > 0) { const d = this.shape(cam, o, o.h * up, from); if (d) list.push(d); }
    }
    const of = new Map(list.map((d) => [d.o, d]));
    this.drawn = drawOrder(list, from).map((o) => of.get(o)!);
    for (const d of this.drawn) this.block(cam, d, look);
    this.names(look);
    return rising;
  }
  /** The block under a point, front one first. */
  pick(at: Spot): string | null {
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const { o, box, faces } = this.drawn[i];
      if (at.x >= box[0] - 3 && at.x <= box[2] + 3 && at.y >= box[1] - 3 && at.y <= box[3] + 3 && faces.some((f) => within(f, at))) return o.key;
    }
    return null;
  }
  /** Where each block's top is on screen. */
  spots() { return this.drawn.map((d) => ({ key: d.o.key, ...middle(d.top) })).filter((p) => p.x > 0 && p.y > 0 && p.x < this.size.w && p.y < this.size.h); }
  crown(key: string): Spot | null {
    const d = this.drawn.find((x) => x.o.key === key);
    return d ? { x: middle(d.top).x, y: d.box[1] } : null;
  }

  private shape(cam: Camera, o: Block, h: number, from: { x: number; z: number }): Drawn | null {
    const at = (x: number, y: number, z: number) => project(cam, this.size, x, y, z);
    const x1 = o.x + o.w, z1 = o.z + o.d;
    // Corners run clockwise from the back left, as the Canvas has them.
    const top = [at(o.x, h, o.z), at(x1, h, o.z), at(x1, h, z1), at(o.x, h, z1)], foot = [at(o.x, 0, o.z), at(x1, 0, o.z), at(x1, 0, z1), at(o.x, 0, z1)];
    if ([...top, ...foot].some((p) => !p)) return null;
    const t = top as NonNullable<(typeof top)[0]>[], f = foot as typeof t, xs = [...t, ...f].map((p) => p.x), ys = [...t, ...f].map((p) => p.y);
    const box: Drawn["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (box[2] < 0 || box[3] < 0 || box[0] > this.size.w || box[1] > this.size.h) return null;
    const side = (a: number, b: number): Face => [t[a], t[b], f[b], f[a]];
    const faces: Face[] = [t, from.z > z1 ? side(3, 2) : from.z < o.z ? side(1, 0) : [], from.x > x1 ? side(2, 1) : from.x < o.x ? side(0, 3) : []];
    return { o, top: t, faces, box };
  }

  private block(cam: Camera, { o, faces, top }: Drawn, look: Look) {
    const { g } = this, scale = middle(top).scale, ink = this.paint("var(--ink)");
    const on = look.chosen === o.key, near = look.over === o.key || look.at === o.key;
    const slab = o.type === "year" ? this.paint("var(--main)") : this.paint(hue(o.color)), solid = o.type === "year" || o.type === "category";
    const edge = Math.max(0.75, Math.min(4, (solid || o.type === "goal" ? 3 : 2) * Math.min(1, scale * 1.3)));
    g.globalAlpha = o.dim ? 0.2 : 1;
    if (scale < 0.13 && o.type !== "year" && !on && !near) {
      // A few pixels across: outlines would only smudge, and a very big plan stays quick without them.
      faces.forEach((f, i) => { if (!f.length) return; trace(g, f); g.fillStyle = slab; g.fill(); if (i) { g.fillStyle = i === 1 ? "rgba(0,0,0,.3)" : "rgba(0,0,0,.5)"; g.fill(); } });
      g.globalAlpha = 1;
      return;
    }
    faces.forEach((f, i) => {
      if (!f.length) return;
      trace(g, f);
      g.fillStyle = i && o.percent !== null ? this.paint("var(--field)") : i || solid ? slab : this.paint(on ? "var(--accent)" : "var(--panel)");
      g.fill();
      if (i) {
        // A goal is built up to its percentage. The rest is still scaffolding.
        if (o.percent !== null) {
          const cut = 1 - o.percent / 100, part: Face = [mix(f[0], f[3], cut), mix(f[1], f[2], cut), f[2], f[3]];
          this.hatch(f, ink, scale);
          if (o.percent > 0) { trace(g, part); g.fillStyle = slab; g.fill(); g.strokeStyle = ink; g.lineWidth = edge; g.stroke(); }
        }
        trace(g, f); g.fillStyle = i === 1 ? "rgba(0,0,0,.16)" : "rgba(0,0,0,.36)"; g.fill();
      }
      trace(g, f); g.strokeStyle = ink; g.lineWidth = edge; g.stroke();
    });
    if (scale >= LEGIBLE) this.write(cam, o, top, slab, on);
    else if (!solid && !on) this.stripe(top, slab);
    if (on || near) {
      trace(g, top); g.strokeStyle = this.paint(on ? "var(--accent)" : "var(--mark)"); g.lineWidth = Math.max(4, edge * 2); g.stroke();
      if (on) { g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); }
    }
    g.globalAlpha = 1;
  }
  private hatch(f: Face, ink: string, scale: number) {
    const { g } = this, n = 9;
    g.save(); trace(g, f); g.clip();
    g.beginPath();
    for (let i = -2; i < n; i++) { const a = mix(f[3], f[2], i / n), b = mix(f[0], f[1], (i + 2) / n); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); }
    g.strokeStyle = ink; g.globalAlpha *= 0.35; g.lineWidth = Math.max(0.5, Math.min(2, 2 * scale)); g.stroke();
    g.restore();
  }
  private stripe(top: Spot[], color: string) {
    const { g } = this;
    trace(g, [top[0], top[1], mix(top[1], top[2], 0.34), mix(top[0], top[3], 0.34)]); g.fillStyle = color; g.fill();
  }

  /** Writing laid on the top of the block, turned over when seen from behind so it is never upside down. */
  private write(cam: Camera, o: Block, t: Spot[], slab: string, on: boolean) {
    const { g } = this, over = Math.cos(cam.yaw) < 0, [a, b, d] = over ? [t[2], t[3], t[1]] : [t[0], t[1], t[3]];
    g.save();
    g.transform((b.x - a.x) / o.w, (b.y - a.y) / o.w, (d.x - a.x) / o.d, (d.y - a.y) / o.d, a.x, a.y);
    g.textBaseline = "middle"; g.textAlign = "left";
    if (o.type === "year") {
      g.fillStyle = INK.year; g.textAlign = "center";
      g.font = `76px ${this.fonts.display}`; g.fillText("2027", o.w / 2, 44);
      g.font = `600 14px ${this.fonts.sans}`; g.fillText("The year under construction", o.w / 2, 90);
    } else if (o.type === "category") {
      g.fillStyle = this.paint(inkOn(o.color)); g.font = `22px ${this.fonts.display}`;
      const rows = this.wrap(o.title.toUpperCase(), o.w - 24, 2);
      rows.forEach((r, i) => g.fillText(r, 12, o.d / 2 + 1 + (i - (rows.length - 1) / 2) * 25));
    } else {
      const bar = 21;
      g.fillStyle = slab; g.fillRect(0, 0, o.w, bar);
      g.fillStyle = this.paint(inkOn(o.color)); g.font = `12px ${this.fonts.mono}`;
      g.fillText(o.label, 9, bar / 2 + 1); g.textAlign = "right";
      const room = o.w - 26 - g.measureText(o.label).width;
      g.fillText(this.wrap(o.meta, room, 1)[0] ?? "", o.w - 9, bar / 2 + 1); g.textAlign = "left";
      g.fillStyle = on ? this.paint("var(--coal)") : this.paint("var(--ink)"); g.font = `600 ${o.type === "goal" ? 17 : 15}px ${this.fonts.sans}`;
      const rows = this.wrap(`${o.done ? "✓ " : ""}${o.title}`, o.w - 18, 2), step = o.type === "goal" ? 20 : 18;
      rows.forEach((r, i) => g.fillText(r, 9, bar + (o.d - bar) / 2 + 1 + (i - (rows.length - 1) / 2) * step));
    }
    if (o.folded && o.inside) {
      const text = `+${o.inside}`; g.font = `600 14px ${this.fonts.mono}`; g.textAlign = "center";
      const w = g.measureText(text).width + 14;
      g.fillStyle = this.paint("var(--field)"); g.strokeStyle = this.paint("var(--ink)"); g.lineWidth = 2;
      g.fillRect(o.w - w - 4, o.d - 26, w, 22); g.strokeRect(o.w - w - 4, o.d - 26, w, 22);
      g.fillStyle = this.paint("var(--ink)"); g.fillText(text, o.w - w / 2 - 4, o.d - 14);
    }
    g.restore();
  }
  /** Splits writing into lines that fit, ending in an ellipsis when it can't. Measured once. */
  private wrap(text: string, room: number, most: number): string[] {
    const { g } = this, key = `${g.font}|${Math.round(room)}|${most}|${text}`, had = this.wraps.get(key);
    if (had) return had;
    const rows: string[] = [];
    let row = "", cut = false;
    const fits = (s: string) => g.measureText(s).width <= room;
    for (const word of text.split(/\s+/).filter(Boolean)) {
      if (fits(row ? `${row} ${word}` : word)) { row = row ? `${row} ${word}` : word; continue; }
      if (rows.length === most - 1) { row = row ? `${row} ${word}` : word; cut = true; break; }
      if (row) rows.push(row);
      row = word;
    }
    if (row) rows.push(row);
    const out = rows.map((r, i) => {
      if (fits(r) && !(cut && i === rows.length - 1)) return r;
      let s = r;
      while (s && !fits(`${s}…`)) s = s.slice(0, -1);
      return `${s.trimEnd()}…`;
    });
    this.wraps.set(key, out);
    return out;
  }

  /** From far off, names stand over the main blocks. Nearer and higher ones go first and the rest wait for room. */
  private names(look: Look) {
    const { g } = this, rank = { year: 0, category: 1, goal: 2, milestone: 9, task: 9, habit: 9 }, taken: number[][] = [];
    const list = this.drawn.map((d) => ({ d, at: middle(d.top) }))
      .filter(({ d, at }) => d.o.key !== look.chosen && (d.o.key === look.over || d.o.key === look.at || (!d.o.dim && at.scale < LEGIBLE && rank[d.o.type] < 9)))
      .sort((a, b) => Number(b.d.o.key === look.over || b.d.o.key === look.at) - Number(a.d.o.key === look.over || a.d.o.key === look.at) || rank[a.d.o.type] - rank[b.d.o.type] || b.at.scale - a.at.scale);
    g.textBaseline = "middle"; g.textAlign = "center";
    for (const { d, at } of list) {
      const { o } = d, big = rank[o.type] < 2, near = o.key === look.over || o.key === look.at;
      if (near && at.scale >= LEGIBLE && !big) continue; // already readable
      if (big && at.scale >= LEGIBLE) continue;
      g.font = big ? `${o.type === "year" ? 26 : 16}px ${this.fonts.display}` : `600 13px ${this.fonts.sans}`;
      const text = this.wrap(big ? o.title.toUpperCase() : o.title, 190, 1)[0] + (!big && o.percent !== null ? ` ${o.percent}%` : "") + (o.folded && o.inside ? ` +${o.inside}` : "");
      const w = g.measureText(text).width + 14, h = o.type === "year" ? 34 : 23, x = Math.max(w / 2 + 3, Math.min(this.size.w - w / 2 - 3, at.x)), y = d.box[1] - h / 2 - 5;
      const me = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
      if (!near && taken.some((t) => me[0] < t[2] + 3 && t[0] < me[2] + 3 && me[1] < t[3] + 3 && t[1] < me[3] + 3)) continue;
      taken.push(me);
      g.fillStyle = o.type === "year" ? this.paint("var(--main)") : o.type === "category" ? this.paint(hue(o.color)) : this.paint("var(--field)");
      g.strokeStyle = this.paint("var(--ink)"); g.lineWidth = 2;
      g.fillRect(me[0], me[1], w, h); g.strokeRect(me[0], me[1], w, h);
      g.fillStyle = o.type === "year" ? INK.year : o.type === "category" ? this.paint(inkOn(o.color)) : this.paint("var(--ink)");
      g.fillText(text, x, y + 1);
    }
  }

  /** Lines run square along the ground, out of the side that faces the other block. */
  private road(cam: Camera, l: Line, now: number) {
    const a = this.byKey.get(l.from), b = this.byKey.get(l.to);
    if (!a || !b) return;
    const up = Math.min(this.grown(a, now), this.grown(b, now));
    if (!up) return;
    const mid = (o: Solid) => ({ x: o.x + o.w / 2, z: o.z + o.d / 2 }), A = mid(a), B = mid(b), right = B.x > A.x;
    const gap = right ? [a.x + a.w, b.x] : [a.x, b.x + b.w], apart = right ? gap[1] > gap[0] : gap[1] < gap[0], turnAt = (gap[0] + gap[1]) / 2;
    const path = apart ? [A, { x: turnAt, z: A.z }, { x: turnAt, z: B.z }, B] : [A, { x: A.x, z: (A.z + B.z) / 2 }, { x: B.x, z: (A.z + B.z) / 2 }, B];
    const { g } = this, s = project(cam, this.size, turnAt, 0, (A.z + B.z) / 2)?.scale ?? cam.zoom;
    g.strokeStyle = this.paint(hue(l.color)); g.globalAlpha = l.dim ? 0.15 : 1;
    g.lineWidth = Math.max(1, Math.min(9, (l.related ? 4 : 7) * s)); g.setLineDash(l.related ? [14 * s + 2, 10 * s + 2] : []);
    g.beginPath();
    for (let i = 1; i < path.length; i++) this.run(cam, path[i - 1], path[i]);
    g.stroke();
  }
  /** A straight piece of ground, cut short where it passes beside the eye. */
  private run(cam: Camera, a: { x: number; z: number }, b: { x: number; z: number }) {
    let p = project(cam, this.size, a.x, 0, a.z), q = project(cam, this.size, b.x, 0, b.z);
    if (!p && !q) return;
    if (!p || !q) {
      let seen = p ? a : b, lost = p ? b : a;
      for (let i = 0; i < 14; i++) { const m = { x: (seen.x + lost.x) / 2, z: (seen.z + lost.z) / 2 }; if (project(cam, this.size, m.x, 0, m.z)) seen = m; else lost = m; }
      const end = project(cam, this.size, seen.x, 0, seen.z)!;
      if (p) q = end; else p = end;
    }
    this.g.moveTo(p!.x, p!.y); this.g.lineTo(q!.x, q!.y);
  }
  private grid(cam: Camera) {
    if (!this.blocks.length) return;
    const e = edges(this.blocks), { g } = this;
    let step = 155;
    while (Math.max(e.x1 - e.x0, e.z1 - e.z0) / step > 50) step *= 2;
    const x0 = Math.floor(e.x0 / step - 1) * step, x1 = Math.ceil(e.x1 / step + 1) * step, z0 = Math.floor(e.z0 / step - 1) * step, z1 = Math.ceil(e.z1 / step + 1) * step;
    g.beginPath();
    for (let x = x0; x <= x1; x += step) this.run(cam, { x, z: z0 }, { x, z: z1 });
    for (let z = z0; z <= z1; z += step) this.run(cam, { x: x0, z }, { x: x1, z });
    g.strokeStyle = this.paint("var(--line)"); g.lineWidth = 1; g.stroke();
  }
}

const mix = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const middle = (t: (Spot & { scale: number })[]) => ({ x: (t[0].x + t[2].x) / 2, y: (t[0].y + t[2].y) / 2, scale: (t[0].scale + t[2].scale) / 2 });
function trace(g: CanvasRenderingContext2D, f: Spot[]) { g.beginPath(); f.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); }
function within(f: Spot[], p: Spot) {
  let inside = false;
  for (let i = 0, j = f.length - 1; i < f.length; j = i++) if (f[i].y > p.y !== f[j].y > p.y && p.x < ((f[j].x - f[i].x) * (p.y - f[i].y)) / (f[j].y - f[i].y) + f[i].x) inside = !inside;
  return inside;
}
