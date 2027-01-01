import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/colour";
import { barColors, COLORS, hue, inkOn, makeScheme, ownCss, PALETTE, PAPER, readTheme, SCHEMES, START, themeFromCookie, themeToCookie } from "@/lib/theme";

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
/** What each role has to do to be usable, whoever chose the colours. */
const readable = (c: Record<string, string>) => {
  const pairs = [
    ...["paper", "panel", "field", "shade"].flatMap((g) => [["ink", g], ["danger-ink", g], ["mark-ink", g], ["muted", g]]),
    ["coal", "accent"], ["chalk", "coal"], ["paper", "ink"], ["accent", "coal"],
  ];
  for (const [text, ground] of pairs) expect(contrast(c[text], c[ground]), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  for (const fill of ["main", "main-deep", "danger"]) expect(contrast("#ffffff", c[fill]), `white on ${fill}`).toBeGreaterThanOrEqual(4.5);
  for (const ground of ["paper", "panel", "field"]) expect(contrast(c.mark, c[ground]), `mark on ${ground}`).toBeGreaterThanOrEqual(3);
};

describe.each(SCHEMES.flatMap((s) => (["light", "dark"] as const).map((mode) => [s.value, mode] as const)))("%s, %s", (scheme, mode) => {
  const c = palette(scheme, mode);
  it("has every role", () => {
    for (const role of ["main", "main-deep", "accent", "coal", "chalk", "ink", "paper", "panel", "field", "shade", "line", "rule", "muted", "mark", "mark-ink", "danger", "danger-ink"]) expect(c[role], role).toMatch(/^#/);
  });
  it("keeps text readable and bars visible", () => readable(c));
  it("matches the browser bar", () => expect(c.paper).toBe(PAPER[scheme][mode]));
});

describe("someone's own scheme", () => {
  const steps = ["00", "55", "aa", "ff"];
  const any = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
  const danger = { light: vars(root[0]), dark: { ...vars(root[0]), ...vars(root[1]) } };
  it("can be read in both modes, whatever is chosen", () => {
    any.forEach((main, i) => any.forEach((paper, j) => {
      const made = makeScheme({ main, accent: any[(i * 7 + j * 3) % any.length], paper });
      for (const mode of ["light", "dark"] as const) readable({ ...danger[mode], ...made[mode] });
      expect(contrast(made.light["danger-on-accent"], made.light.accent)).toBeGreaterThanOrEqual(4.5);
    }));
  }, 30_000);
  it("leaves colours that already work alone", () => {
    for (const own of Object.values(START)) expect(makeScheme(own).light).toMatchObject(own);
  });
  it("starts from what the ready-made schemes show", () => {
    for (const { value } of SCHEMES) expect(palette(value, "light")).toMatchObject(START[value]);
  });
  it("only puts checked colours in the page", () => {
    expect(ownCss({ ...START.blueprint, accent: "red}</style><script>" })).toBe("");
    expect(ownCss(START.blueprint)).toMatch(/^[\w\s:#;{}[\]="()@,-]+$/);
  });
});

describe("item colours", () => {
  const sides = (v: string) => (v.startsWith("light-dark") ? v.match(/#\w{6}/g)! : [v, v]);
  it("can be read, and seen, in both modes", () => {
    for (const color of [...PALETTE.map((p) => p.value), "#ffffff", "#000000", "#808080", "#ffff00", "#0000ff"]) {
      const shown = sides(hue(color)), text = sides(inkOn(color));
      [PAPER.construction.light, PAPER.construction.dark].forEach((page, i) => {
        expect(contrast(text[i], shown[i]), `text on ${color}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(shown[i], page), `${color} on the page`).toBeGreaterThanOrEqual(1.4);
      });
    }
    expect(hue("transparent")).toBe("transparent");
  });
  it("still offers the first six, each once", () => {
    const values = PALETTE.map((p) => p.value);
    expect(new Set(values).size).toBe(values.length);
    for (const c of COLORS) expect(values).toContain(c.value);
  });
});

describe("the choice", () => {
  it("survives the cookie", () => expect(themeFromCookie(themeToCookie({ mode: "auto", scheme: "flyposter" }))).toEqual({ mode: "auto", scheme: "flyposter" }));
  it("carries someone's own colours", () => {
    const t = { mode: "dark" as const, scheme: "custom" as const, own: { main: "#123456", accent: "#abcdef", paper: "#fefefe" } };
    expect(themeFromCookie(themeToCookie(t))).toEqual(t);
    expect(themeFromCookie("dark.custom.nope").scheme).toBe("construction");
    expect(barColors(t)).toEqual([{ color: makeScheme(t.own).dark.paper }]);
  });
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
