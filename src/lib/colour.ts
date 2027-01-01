/* Colour sums. Shades move in OKLCH, where a step in lightness looks like an even step and the hue stays put. */
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const light = (hex: string) => channels(hex).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
/** How far apart two colours are to read, from 1 to 21. Text needs 4.5. */
export function contrast(a: string, b: string) {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export interface Lch { l: number; c: number; h: number }
export function toLch(hex: string): Lch {
  const [r, g, b] = channels(hex);
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}
/** Colours a screen can't show give up strength, never hue or lightness. */
export function toHex({ l, c, h }: Lch): string {
  for (; ; c = c < 0.002 ? 0 : c - 0.002) {
    const A = c * Math.cos(h), B = c * Math.sin(h);
    const [x, y, z] = [l + 0.3963377774 * A + 0.2158037573 * B, l - 0.1055613458 * A - 0.0638541728 * B, l - 0.0894841775 * A - 1.291485548 * B].map((v) => v ** 3);
    const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
    if (c > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) continue;
    return "#" + rgb.map((v) => Math.min(1, Math.max(0, v))).map((v) => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, "0")).join("");
  }
}
/** The nearest lighter (or darker) shade that passes. One that already does comes back untouched. */
export function nudge(hex: string, towards: "light" | "dark", passes: (hex: string) => boolean): string {
  const at = toLch(hex);
  let shade = hex.toLowerCase();
  const step = towards === "light" ? 0.008 : -0.008;
  for (let l = at.l; !passes(shade) && (step > 0 ? l < 1 : l > 0); ) {
    l = Math.min(1, Math.max(0, l + step));
    shade = toHex({ ...at, l });
  }
  return shade;
}
