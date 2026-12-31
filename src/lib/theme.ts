/* The look someone picks. The colours themselves are in app/themes.css. */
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
export type Scheme = (typeof SCHEMES)[number]["value"];
export interface Theme { mode: Mode; scheme: Scheme }

const pick = <T extends string>(options: readonly { value: T }[], v: unknown) => (options.find((o) => o.value === v) ?? options[0]).value;
/** Anything missing or unknown falls back to the original look. */
export const readTheme = (mode: unknown, scheme: unknown): Theme => ({ mode: pick(MODES, mode), scheme: pick(SCHEMES, scheme) });

/** Kept in a cookie as well as the account, so the server can send the page in the right colours from the first moment. */
export const THEME_COOKIE = "theme";
export const themeToCookie = (t: Theme) => `${t.mode}.${t.scheme}`;
export const themeFromCookie = (value: string | undefined): Theme => readTheme(...((value ?? "").split(".") as [string, string]));

/** Colours for the browser's own bar, which can't read the page's styles. A test keeps them the same as --paper. */
export const PAPER: Record<Scheme, { light: string; dark: string }> = {
  construction: { light: "#f2ebdd", dark: "#1d1b19" }, blueprint: { light: "#e9eff7", dark: "#121c31" },
  greenhouse: { light: "#edf0e2", dark: "#17231c" }, flyposter: { light: "#f3ecf2", dark: "#211826" },
};
export const barColors = ({ mode, scheme }: Theme): { media?: string; color: string }[] =>
  mode === "auto"
    ? [{ media: "(prefers-color-scheme: light)", color: PAPER[scheme].light }, { media: "(prefers-color-scheme: dark)", color: PAPER[scheme].dark }]
    : [{ color: PAPER[scheme][mode] }];

/** A category's saved colour, as shown: dark mode swaps the few that would disappear. */
export const hue = (color: string) => (color.startsWith("#") ? `var(--hue-${color.slice(1).toLowerCase()}, ${color})` : color);
/** Text that reads on that colour. */
export const inkOn = (color: string) => `var(--on-${color.slice(1).toLowerCase()}, ${color.toUpperCase() === "#E9B83F" ? "#171717" : "#FFFFFF"})`;
