/* The look someone picks. The ready-made colours are in app/themes.css; someone's own are worked out here. */
import { contrast, isHex, nudge, toHex, toLch } from "./colour";

export const MODES = [
  { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Match my device" },
] as const;
export const SCHEMES = [
  { value: "construction", label: "Construction", about: "Red, yellow and cream" },
  { value: "blueprint", label: "Blueprint", about: "Drafting blue and orange" },
  { value: "greenhouse", label: "Greenhouse", about: "Deep green and pink" },
  { value: "flyposter", label: "Fly poster", about: "Magenta and lime" },
] as const;
export type Mode = (typeof MODES)[number]["value"];
type Ready = (typeof SCHEMES)[number]["value"];
export type Scheme = Ready | "custom";
/** The three colours a person chooses. Everything else follows from them. */
export interface Own { main: string; accent: string; paper: string }
export interface Theme { mode: Mode; scheme: Scheme; own?: Own }

/** Saved as "d52b26-e9b83f-f2ebdd", in the account and in the cookie. */
export const ownToText = (o: Own) => [o.main, o.accent, o.paper].map((c) => c.slice(1).toLowerCase()).join("-");
export function ownFromText(text: unknown): Own | undefined {
  if (typeof text !== "string" || !/^[0-9a-f]{6}(-[0-9a-f]{6}){2}$/.test(text)) return undefined;
  const [main, accent, paper] = text.split("-").map((c) => `#${c}`);
  return { main, accent, paper };
}

const pick = <T extends string>(options: readonly { value: T }[], v: unknown) => (options.find((o) => o.value === v) ?? options[0]).value;
/** Anything missing or unknown falls back to the original look. */
export function readTheme(mode: unknown, scheme: unknown, own?: unknown): Theme {
  const colours = ownFromText(own);
  return { mode: pick(MODES, mode), scheme: scheme === "custom" && colours ? "custom" : pick(SCHEMES, scheme), ...(colours && { own: colours }) };
}

/** Kept in a cookie as well as the account, so the server can send the page in the right colours from the first moment. */
export const THEME_COOKIE = "theme";
export const themeToCookie = (t: Theme) => [t.mode, t.scheme, ...(t.own ? [ownToText(t.own)] : [])].join(".");
export const themeFromCookie = (value: string | undefined): Theme => readTheme(...((value ?? "").split(".") as [string, string, string?]));

/** Colours for the browser's own bar, which can't read the page's styles. A test keeps them the same as --paper. */
export const PAPER: Record<Ready, { light: string; dark: string }> = {
  construction: { light: "#f2ebdd", dark: "#1d1b19" }, blueprint: { light: "#e9eff7", dark: "#121c31" },
  greenhouse: { light: "#edf0e2", dark: "#17231c" }, flyposter: { light: "#f3ecf2", dark: "#211826" },
};
/** Where a new scheme starts from. A test keeps these the same as the stylesheet too. */
export const START: Record<Ready, Own> = {
  construction: { main: "#d52b26", accent: "#e9b83f", paper: PAPER.construction.light }, blueprint: { main: "#1f4fbf", accent: "#f5a24a", paper: PAPER.blueprint.light },
  greenhouse: { main: "#1c6b46", accent: "#f2a3b4", paper: PAPER.greenhouse.light }, flyposter: { main: "#8a1fa0", accent: "#c8e23c", paper: PAPER.flyposter.light },
};
export const barColors = ({ mode, scheme, own }: Theme): { media?: string; color: string }[] => {
  const made = scheme === "custom" ? makeScheme(own ?? START.construction) : undefined;
  const paper = made ? { light: made.light.paper, dark: made.dark.paper } : PAPER[scheme as Ready];
  return mode === "auto" ? [{ media: "(prefers-color-scheme: light)", color: paper.light }, { media: "(prefers-color-scheme: dark)", color: paper.dark }] : [{ color: paper[mode] }];
};

const ROLES = ["main", "main-deep", "accent", "coal", "chalk", "ink", "paper", "panel", "field", "shade", "line", "rule", "muted", "mark", "mark-ink", "danger-on-accent"] as const;
export type Roles = Record<(typeof ROLES)[number], string>;
const DANGER = { light: "#a81d19", dark: "#ff958c", accent: "#8c1512" };
/**
 * Every role, in both modes, from three colours. Any that couldn't be read moves to the nearest shade that can,
 * so no choice can make a page unreadable. Compare `light` with what was asked for to see what moved.
 */
export function makeScheme(own: Own): { light: Roles; dark: Roles } {
  const base = toLch(own.paper);
  const tint = (l: number, most: number) => toHex({ l, c: Math.min(base.c, most), h: base.h });
  const all = (text: string, grounds: string[], least: number) => grounds.every((g) => contrast(text, g) >= least);

  const coal = tint(0.2, 0.035);
  const shadeOf = (paper: string) => { const p = toLch(paper); return toHex({ ...p, l: p.l - 0.055 }); };
  // The ground has to be pale enough for error messages to read on its darkest part.
  const paper = nudge(own.paper, "light", (p) => all(DANGER.light, [shadeOf(p)], 4.5));
  const p = toLch(paper);
  const shade = shadeOf(paper), panel = toHex({ ...p, l: p.l + (1 - p.l) * 0.6, c: p.c / 2 });
  const grounds = [paper, panel, "#ffffff", shade];
  const main = nudge(own.main, "dark", (c) => contrast(c, "#ffffff") >= 4.5);
  const night = tint(0.15, 0.03);
  const accent = nudge(own.accent, "light", (c) => all(c, [coal, night], 4.5));
  const deep = toLch(main);
  const shared = { main, "main-deep": toHex({ ...deep, l: Math.max(0, deep.l - 0.1) }), accent, chalk: paper, "danger-on-accent": all(DANGER.accent, [accent], 4.5) ? DANGER.accent : coal };

  const dark = { paper: tint(0.225, 0.035), panel: tint(0.265, 0.035), field: tint(0.18, 0.03), shade: tint(0.33, 0.04) };
  const dim = Object.values(dark);
  return {
    light: {
      ...shared, coal, ink: coal, paper, panel, field: "#ffffff", shade, line: toHex({ ...p, l: p.l - 0.16 }), rule: toHex({ ...p, l: p.l - 0.28 }),
      muted: nudge(tint(0.47, 0.04), "dark", (c) => all(c, grounds, 4.5)),
      mark: nudge(main, "dark", (c) => all(c, grounds, 3)), "mark-ink": nudge(main, "dark", (c) => all(c, grounds, 4.5)),
    },
    dark: {
      ...shared, coal: night, ink: tint(0.94, 0.03), ...dark, line: tint(0.44, 0.05), rule: tint(0.57, 0.05),
      muted: nudge(tint(0.77, 0.04), "light", (c) => all(c, dim, 4.5)),
      mark: nudge(main, "light", (c) => all(c, dim, 3)), "mark-ink": nudge(main, "light", (c) => all(c, dim, 4.5)),
    },
  };
}
const declare = (r: Roles) => ROLES.map((k) => `--${k}:${r[k]}`).join(";");
/** The same shape as a scheme in themes.css: paper always prints light. Only checked colours ever reach it. */
export function ownCss(own: Own | undefined): string {
  if (!own || ![own.main, own.accent, own.paper].every(isHex)) return "";
  const { light, dark } = makeScheme(own), me = ':root[data-scheme="custom"]';
  return `${me}{${declare(light)}}@media screen{${me}[data-mode="dark"]{${declare(dark)}}}@media screen and (prefers-color-scheme:dark){${me}[data-mode="auto"]{${declare(dark)}}}`;
}

export const COLORS = [
  { value: "#D52B26", label: "Red" }, { value: "#171717", label: "Ink" }, { value: "#E9B83F", label: "Yellow" },
  { value: "#7A1512", label: "Oxide" }, { value: "#8A6A12", label: "Ochre" }, { value: "#6B6355", label: "Concrete" },
];
/** What an item can be painted, around the wheel. Any other colour can be mixed beside it. */
export const PALETTE = [
  COLORS[3], COLORS[0], { value: "#E8622C", label: "Brick" }, { value: "#F2A23C", label: "Orange" }, COLORS[2],
  { value: "#C8E23C", label: "Lime" }, { value: "#5A9E3E", label: "Leaf" }, { value: "#1C6B46", label: "Green" }, { value: "#1E8787", label: "Teal" }, { value: "#6FC3DB", label: "Sky" },
  { value: "#1F4FBF", label: "Blue" }, { value: "#1B2A5B", label: "Navy" }, { value: "#6A4BC4", label: "Violet" }, { value: "#8A1FA0", label: "Purple" }, { value: "#C2326B", label: "Raspberry" },
  { value: "#F2A3B4", label: "Pink" }, { value: "#B98A62", label: "Clay" }, COLORS[4], COLORS[5], COLORS[1],
];

/* Item colours can be anything, so each mode shows the nearest shade that stands out from its page. Ink swaps to cream. */
const seen = (color: string, mode: "light" | "dark") =>
  mode === "dark" && color.toUpperCase() === "#171717" ? "#e6ddcc"
    : nudge(color, mode === "dark" ? "light" : "dark", (c) => contrast(c, PAPER.construction[mode]) >= (mode === "dark" ? 2.5 : 1.4));
const textOn = (color: string) => ["#ffffff", "#171717", "#000000"].find((t) => contrast(t, color) >= 4.5)!;
const byMode = (light: string, dark: string) => (light === dark ? light : `light-dark(${light}, ${dark})`);
/** An item's saved colour, as shown. */
export const hue = (color: string) => (isHex(color) ? byMode(seen(color, "light"), seen(color, "dark")) : color);
/** Text that reads on that colour. */
export const inkOn = (color: string) => (isHex(color) ? byMode(textOn(seen(color, "light")), textOn(seen(color, "dark"))) : "inherit");
