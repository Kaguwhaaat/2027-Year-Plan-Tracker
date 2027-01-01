import { describe, expect, it } from "vitest";
import { drawOrder, edges, fit, ground, hides, keepNear, nextOver, packCamera, project, readCamera, slide, START, TILT, turn, zoomAt, ZOOM, type Camera, type Solid } from "@/lib/map-3d";
import { chooseView, mapView } from "@/lib/map-view";

const S = { w: 1000, h: 700 };
const cam: Camera = { x: 0, z: 0, ...START, zoom: 0.8 };
const block = (key: string, x: number, z: number, h = 50): Solid => ({ key, x, z, w: 230, d: 70, h });
const box = (c: Camera, o: Solid): [number, number, number, number] => {
  const p = [o.x, o.x + o.w].flatMap((x) => [o.z, o.z + o.d].flatMap((z) => [0, o.h].map((y) => project(c, S, x, y, z)!)));
  return [Math.min(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.x)), Math.max(...p.map((q) => q.y))];
};

describe("3D view: looking", () => {
  it("puts the point looked at in the middle, at the zoom asked for", () => {
    const p = project(cam, S, 0, 0, 0)!;
    expect([p.x, p.y, p.scale]).toEqual([500, 350, 0.8]);
  });
  it("shows the Canvas the right way round from above: right is right, down is down, up is towards you", () => {
    const top: Camera = { ...cam, yaw: 0, pitch: TILT.top };
    expect(project(top, S, 100, 0, 0)!.x).toBeGreaterThan(500);
    expect(project(top, S, 0, 0, 100)!.y).toBeGreaterThan(350);
    expect(project(cam, S, 0, 100, 0)!.y).toBeLessThan(350);
    expect(project(top, S, 0, 100, 0)!.scale).toBeGreaterThan(0.8);
  });
  it("finds the ground under any point it drew", () => {
    for (const yaw of [-2, -0.5, 0, 1.2, 3]) for (const pitch of [TILT.low, 0.9, TILT.top]) {
      const c = { ...cam, yaw, pitch, x: 300, z: -120 }, p = project(c, S, 410, 0, 35)!, g = ground(c, S, p)!;
      expect(g.x).toBeCloseTo(410, 4); expect(g.z).toBeCloseTo(35, 4);
    }
  });
  it("draws nothing that is behind the eye, and finds no ground above the horizon", () => {
    expect(project({ ...cam, yaw: 0, pitch: TILT.low }, S, 0, 0, 5000)).toBeNull();
    expect(ground({ ...cam, pitch: TILT.low }, S, { x: 500, y: -5000 })).toBeNull();
  });
  it("turns all the way round but never tips over", () => {
    expect(turn(cam, Math.PI * 2, 0).yaw).toBeCloseTo(cam.yaw);
    expect(turn(cam, 0, 9).pitch).toBe(TILT.top);
    expect(turn(cam, 0, -9).pitch).toBe(TILT.low);
  });
  it("zooms about the pointer and within limits", () => {
    const at = { x: 720, y: 500 }, before = ground(cam, S, at)!, after = ground(zoomAt(cam, S, 1.6, at), S, at)!;
    expect(after.x).toBeCloseTo(before.x, 4); expect(after.z).toBeCloseTo(before.z, 4);
    expect(zoomAt(cam, S, 1e6).zoom).toBe(ZOOM.max);
    expect(zoomAt(cam, S, 1e-6).zoom).toBe(ZOOM.min);
  });
  it("slides with the hand, and stops just past the edge of the plan", () => {
    const c = slide(cam, S, 60, 40), p = project(c, S, 0, 0, 0)!;
    expect(p.x).toBeGreaterThan(540); expect(p.y).toBeGreaterThan(370);
    const all = [block("a", 0, 0), block("b", 600, 300)];
    expect(keepNear({ ...cam, x: 9e5, z: -9e5 }, all)).toMatchObject({ x: 830 + 175, z: -175 });
  });
});

describe("3D view: fitting", () => {
  const plans = { one: [block("a", 40, 40)], wide: Array.from({ length: 9 }, (_, i) => block(`${i}`, i * 310, 0, 190)), tall: Array.from({ length: 300 }, (_, i) => block(`${i}`, (i % 4) * 310, i * 112)) };
  it("brings every block on screen from any side, without going closer than asked", () => {
    for (const all of Object.values(plans)) for (const yaw of [-0.5, 0, 1.6, 3]) for (const size of [S, { w: 375, h: 480 }]) {
      const c = fit({ ...cam, yaw }, size, all);
      expect(c.zoom).toBeLessThanOrEqual(1);
      for (const o of all) for (const x of [o.x, o.x + o.w]) for (const y of [0, o.h]) {
        const p = project(c, size, x, y, o.z)!;
        expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(size.w); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(size.h);
      }
    }
  });
  it("copes with an empty plan", () => expect(fit(cam, S, []).zoom).toBeGreaterThan(0));
  it("measures the plan", () => expect(edges(plans.wide)).toEqual({ x0: 0, x1: 8 * 310 + 230, z0: 0, z1: 70 }));
});

describe("3D view: which block is in front", () => {
  it("knows when one can hide another", () => {
    const back = block("back", 0, 0), front = block("front", 0, 112);
    expect(hides(front, back, { x: 100, z: 900 })).toBe(true);
    expect(hides(back, front, { x: 100, z: 900 })).toBe(false);
    expect(hides(front, back, { x: 100, z: -900 })).toBe(false);
  });
  it("draws everything once, and never a block before one it hides", () => {
    const all = Array.from({ length: 60 }, (_, i) => block(`${i}`, (i % 5) * 310 + (i % 3) * 20, Math.floor(i / 5) * 112, 20 + (i % 4) * 50));
    for (let yaw = -3; yaw < 3; yaw += 0.37) {
      const c = fit({ ...cam, yaw }, S, all), e = { x: c.x + (1500 / c.zoom) * Math.cos(c.pitch) * Math.sin(c.yaw), z: c.z + (1500 / c.zoom) * Math.cos(c.pitch) * Math.cos(c.yaw) };
      const list = all.map((o) => ({ o, box: box(c, o) })), order = drawOrder(list, e), at = new Map(order.map((o, i) => [o.key, i]));
      expect(at.size).toBe(60);
      for (const a of list) for (const b of list) if (a !== b && a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3] && hides(a.o, b.o, e)) expect(at.get(a.o.key)!).toBeGreaterThan(at.get(b.o.key)!);
    }
  });
});

describe("3D view: keys and memory", () => {
  it("steps to the nearest block that way", () => {
    const o = [{ key: "right", x: 100, y: 5 }, { key: "far", x: 300, y: 0 }, { key: "down", x: 10, y: 80 }];
    expect(nextOver({ x: 0, y: 0 }, o, "ArrowRight")).toBe("right");
    expect(nextOver({ x: 0, y: 0 }, o, "ArrowDown")).toBe("down");
    expect(nextOver({ x: 0, y: 0 }, o, "ArrowLeft")).toBeNull();
  });
  it("reads back a saved view and ignores a broken one", () => {
    expect(readCamera(packCamera(cam))).toEqual(cam);
    for (const bad of [null, 3, {}, { ...cam, zoom: "1" }, { ...cam, x: NaN }]) expect(readCamera(bad)).toBeNull();
    expect(readCamera({ ...cam, zoom: 1e9, pitch: -4 })).toMatchObject({ zoom: ZOOM.max, pitch: TILT.low });
  });
  it("remembers 3D on phones and bigger screens separately", () => {
    expect(mapView(chooseView("3d", false), false)).toBe("3d");
    expect(mapView(chooseView("3d", false), true)).toBe("list");
    expect(mapView(chooseView("3d", true), true)).toBe("3d");
  });
});
