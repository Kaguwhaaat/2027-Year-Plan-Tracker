import type { CSSProperties } from "react";

/* A concrete skyline that goes up tower by tower. Decoration only: unlike the report's city, its heights mean nothing. */
const W = 640, H = 240;
type Layer = { fill: string; window: string; depth: string; /** x, width, height, and whether it carries an overhanging top. */ towers: [number, number, number, boolean?][] };
const LAYERS: Layer[] = [
  { fill: "var(--main-deep)", window: "var(--main)", depth: "far", towers: [[-6, 44, 96], [44, 36, 138, true], [90, 52, 110], [150, 34, 168], [192, 48, 128, true], [250, 40, 186], [300, 56, 142], [366, 38, 202, true], [414, 48, 156], [470, 36, 120], [514, 54, 190, true], [578, 70, 134]] },
  { fill: "var(--coal)", window: "var(--main)", depth: "mid", towers: [[16, 50, 64], [78, 44, 92, true], [134, 60, 58], [206, 42, 116], [262, 56, 84, true], [338, 46, 128], [452, 58, 102], [528, 44, 74], [590, 60, 110, true]] },
  { fill: "var(--chalk)", window: "var(--coal)", depth: "near", towers: [[-10, 62, 34], [60, 40, 52], [112, 70, 30], [196, 46, 62, true], [256, 64, 40], [334, 48, 74], [396, 74, 36], [484, 44, 58, true], [542, 60, 32], [610, 50, 66]] },
];

function windows(x: number, w: number, top: number) {
  let d = "";
  for (let y = top + 9; y < H - 4; y += 11) d += `M${x + w * 0.16} ${y}H${x + w * 0.84}`;
  return d;
}
export function Skyline({ className, style, onView }: { className?: string; style?: CSSProperties; /** Wait until it is scrolled to. */ onView?: boolean }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false" className={`${onView ? "on-scroll-city" : ""} ${className ?? ""}`} style={style}>
      {LAYERS.map((l, n) => (
        <g key={l.depth} className={`layer-${l.depth}`}>
          {l.towers.map(([x, w, h, cap], i) => (
            <g key={x} className="tower" style={{ animationDelay: `${300 + n * 260 + i * 55}ms` }}>
              {/* The foot runs on below the picture, so a layer that shifts never shows a gap. */}
              <path d={`M${x} ${H - h}H${x + w}V${H + 90}H${x}Z`} fill={l.fill} />
              <path d={windows(x, w, H - h + (cap ? 14 : 0))} stroke={l.window} strokeWidth="3.5" fill="none" />
              {cap && <path d={`M${x - 5} ${H - h}H${x + w + 5}V${H - h + 15}H${x - 5}Z`} fill={l.fill} />}
            </g>
          ))}
          {l.depth === "mid" && <g className="tower" style={{ animationDelay: "1400ms" }}>
            <path d={`M420 ${H + 90}V34M432 ${H + 90}V34M420 46L432 58M432 46L420 58M420 70L432 82M432 70L420 82M420 94L432 106M432 94L420 106M420 118L432 130M432 118L420 130M380 40H584M426 18L390 40M426 18L570 40M426 40V18`} stroke="var(--coal)" strokeWidth="4" fill="none" />
            <path d="M382 40H402V58H382Z" fill="var(--coal)" />
            <g className="loop hoist"><path d="M470 40V84" stroke="var(--coal)" strokeWidth="2.5" /><path d="M456 84H484V98H456Z" fill="var(--accent)" /></g>
          </g>}
        </g>
      ))}
    </svg>
  );
}
