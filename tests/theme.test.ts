import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { barColors, hue, inkOn, PAPER, readTheme, SCHEMES, themeFromCookie, themeToCookie } from "@/lib/theme";

const css = readFileSync("src/app/themes.css", "utf8");
const vars = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const block = (start: string) => {
  const from = css.indexOf(start);
  expect(from, start).toBeGreaterThan(-1);
  return css.slice(from, css.indexOf("\n}", from));
};
const root = block(":root {").split("@variant night");
/** Everything a page in this scheme and mode can use. */
const palette = (scheme: string, mode: "light" | "dark"): Record<string, string> => {
  const light = { ...vars(root[0]), ...vars(block(`[data-scheme="${scheme}"] {\n  --main`)) };
  return mode === "light" ? light : { ...light, ...vars(root[1]), ...vars(block(`:root[data-scheme="${scheme}"]`)) };
};
const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe.each(SCHEMES.flatMap((s) => (["light", "dark"] as const).map((mode) => [s.value, mode] as const)))("%s, %s", (scheme, mode) => {
  const c = palette(scheme, mode);
  it("has every role", () => {
    for (const role of ["main", "main-deep", "accent", "coal", "chalk", "ink", "paper", "panel", "field", "shade", "line", "rule", "muted", "mark", "mark-ink", "danger", "danger-ink"]) expect(c[role], role).toMatch(/^#/);
  });
  it("keeps text readable on every ground (4.5 to 1)", () => {
    const pairs = [
      ...["paper", "panel", "field", "shade"].flatMap((g) => [["ink", g], ["danger-ink", g], ["mark-ink", g], ["muted", g]]),
      ["coal", "accent"], ["chalk", "coal"], ["paper", "ink"], ["accent", "coal"],
    ];
    for (const [text, ground] of pairs) expect(contrast(c[text], c[ground]), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    for (const fill of ["main", "main-deep", "danger"]) expect(contrast("#ffffff", c[fill]), `white on ${fill}`).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps bars and bricks visible (3 to 1)", () => {
    for (const ground of ["paper", "panel", "field"]) expect(contrast(c.mark, c[ground]), `mark on ${ground}`).toBeGreaterThanOrEqual(3);
  });
  it("matches the browser bar", () => expect(c.paper).toBe(PAPER[scheme][mode]));
});

describe("category colours", () => {
  it("can be read, and seen, in both modes", () => {
    const dark = vars(root[1]);
    for (const color of ["#D52B26", "#171717", "#E9B83F", "#7A1512", "#8A6A12", "#6B6355"]) {
      const key = color.slice(1).toLowerCase(), text = inkOn(color).match(/, (#\w+)\)/)![1];
      expect(hue(color)).toBe(`var(--hue-${key}, ${color})`);
      expect(contrast(text, color), color).toBeGreaterThanOrEqual(4.5);
      const shown = dark[`hue-${key}`] ?? color;
      expect(contrast(dark[`on-${key}`] ?? text, shown), `${color} in the dark`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(shown, PAPER.construction.dark), `${color} on a dark page`).toBeGreaterThanOrEqual(2.5);
    }
    expect(hue("transparent")).toBe("transparent");
  });
});

describe("the choice", () => {
  it("survives the cookie", () => expect(themeFromCookie(themeToCookie({ mode: "auto", scheme: "flyposter" }))).toEqual({ mode: "auto", scheme: "flyposter" }));
  it("falls back to the original look", () => {
    const original = { mode: "light", scheme: "construction" };
    expect(themeFromCookie(undefined)).toEqual(original);
    expect(themeFromCookie('"><script>.x')).toEqual(original);
    expect(readTheme(null, "gone")).toEqual(original);
  });
  it("gives the browser bar one colour, or one per device mode", () => {
    expect(barColors({ mode: "dark", scheme: "blueprint" })).toEqual([{ color: "#121c31" }]);
    expect(barColors({ mode: "auto", scheme: "blueprint" })).toHaveLength(2);
  });
});
