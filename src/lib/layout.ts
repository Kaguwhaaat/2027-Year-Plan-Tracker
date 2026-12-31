import { childMap, type TreeNode } from "./hierarchy";

export interface XY { x: number; y: number }
export const NODE_W = 230;
const COL = 310;
const ROW = 112;

/**
 * Classic mind-map layout: 2027 in the middle, branches balanced left and right.
 * Returns top-left positions for every node; detached nodes queue up underneath.
 */
export function autoLayout(nodes: TreeNode[]): Map<string, XY> {
  const kids = childMap(nodes);
  const pos = new Map<string, XY>([["year", { x: 0, y: 0 }]]);
  const size = new Map<string, number>();
  const measure = (key: string): number => {
    const cached = size.get(key);
    if (cached) return cached;
    size.set(key, 1);
    const s = Math.max(1, (kids.get(key) ?? []).reduce((n, k) => n + measure(k.key), 0));
    size.set(key, s);
    return s;
  };
  const place = (n: TreeNode, depth: number, dir: 1 | -1, top: number) => {
    const h = measure(n.key);
    pos.set(n.key, { x: dir * (depth * COL + 40), y: (top + (h - 1) / 2) * ROW });
    let y = top;
    for (const k of kids.get(n.key) ?? []) {
      place(k, depth + 1, dir, y);
      y += measure(k.key);
    }
  };
  const roots = kids.get("year") ?? [];
  const total = roots.reduce((n, r) => n + measure(r.key), 0);
  const right: TreeNode[] = [];
  const left: TreeNode[] = [];
  let used = 0;
  for (const r of roots) {
    (used < total / 2 ? right : left).push(r);
    used += measure(r.key);
  }
  let bottom = 0;
  for (const [side, dir] of [[right, 1], [left, -1]] as const) {
    const h = side.reduce((n, r) => n + measure(r.key), 0);
    let y = -(h - 1) / 2;
    for (const r of side) {
      place(r, 1, dir, y);
      y += measure(r.key);
    }
    bottom = Math.max(bottom, h / 2);
  }
  let y = bottom + 1;
  for (const n of nodes.filter((n) => !n.parent)) {
    place(n, 0, 1, y);
    y += measure(n.key);
  }
  return pos;
}

/** Saved positions win. A node never placed by hand appears beside its parent, wherever that has been moved to. */
export function resolvePositions(nodes: TreeNode[], year: XY = { x: 0, y: 0 }): Map<string, XY> {
  const auto = autoLayout(nodes);
  const out = new Map<string, XY>([["year", year]]);
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const placed: XY[] = [year];
  const clash = (p: XY) => placed.some((q) => Math.abs(p.x - q.x) < NODE_W && Math.abs(p.y - q.y) < ROW - 20);
  const resolve = (key: string): XY => {
    const known = out.get(key);
    if (known) return known;
    const n = byKey.get(key);
    const a = auto.get(key) ?? { x: 0, y: 0 };
    if (!n) return a;
    out.set(key, a);
    let p: XY = a;
    if (n.entity.map_x !== null && n.entity.map_y !== null) p = { x: n.entity.map_x, y: n.entity.map_y };
    else if (n.parent) {
      const pa = auto.get(n.parent) ?? { x: 0, y: 0 };
      const pr = resolve(n.parent);
      p = { x: a.x + pr.x - pa.x, y: a.y + pr.y - pa.y };
    }
    if (n.entity.map_x === null) while (clash(p)) p = { x: p.x, y: p.y + ROW };
    out.set(key, p);
    placed.push(p);
    return p;
  };
  // Hand-placed nodes claim their spots first, so new ones settle around them.
  for (const n of nodes) if (n.entity.map_x !== null) resolve(n.key);
  for (const n of nodes) resolve(n.key);
  return out;
}
