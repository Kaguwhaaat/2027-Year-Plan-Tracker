import { fmt } from "@/lib/dates";
import { BRICKS, WALL_H, WALL_W } from "@/lib/year-wall";
import type { ISODate } from "@/lib/types";

const W = 20, H = 11, GAP = 1.6;

/**
 * "2027" in 365 bricks, one per day. Laid = work was recorded that day.
 * With no data it draws the finished wall, for the landing page.
 */
export function YearWall({ days, today, animate, className, tone = "ink", stacked, picked }: {
  days?: Map<ISODate, number>; today?: ISODate; animate?: boolean; className?: string; tone?: "ink" | "red"; stacked?: boolean;
  /** A day to outline. Each brick also carries its date, for a page that lets people choose one. */
  picked?: ISODate;
}) {
  // Stacked: 20 over 27, for poster-sized use.
  const at = (b: (typeof BRICKS)[number]) => (stacked && b.digit > 1 ? { x: b.x - 23 + (b.digit === 3 ? 1 : 0), y: b.y + WALL_H + 2 } : b);
  const cols = stacked ? 21 : WALL_W;
  const rows = stacked ? WALL_H * 2 + 2 : WALL_H;
  const laid = days ? BRICKS.filter((b) => days.has(b.date)).length : 365;
  const solid = tone === "red" ? "var(--chalk)" : "var(--mark)";
  return (
    <svg viewBox={`-1 -1 ${cols * W + 2} ${rows * H + 2}`} className={className} role="img"
      aria-label={days ? `The year 2027 drawn in 365 bricks. ${laid} ${laid === 1 ? "day has" : "days have"} recorded work.` : "The year 2027 drawn in 365 bricks, one for every day"}>
      {BRICKS.map((b, i) => {
        const on = !days || days.has(b.date);
        const now = b.date === today;
        return (
          <rect key={b.date} data-day={b.date} x={at(b).x * W + GAP / 2} y={at(b).y * H + GAP / 2} width={W - GAP} height={H - GAP}
            fill={now ? "var(--accent)" : on ? solid : "transparent"} stroke={on || now ? "none" : today && b.date < today ? "var(--muted)" : "var(--rule)"} strokeWidth={0.8}
            className={animate ? "lay brick" : undefined} style={animate ? { animationDelay: `${i * 4}ms` } : undefined}>
            {days && <title>{`${fmt(b.date)}: ${now ? "today, " : ""}${days.get(b.date) ?? "nothing"} recorded`}</title>}
          </rect>
        );
      })}
      {BRICKS.filter((b) => b.date === picked).map((b) => <rect key="picked" x={at(b).x * W - 1} y={at(b).y * H - 1} width={W + 2} height={H + 2} fill="var(--accent)" stroke="var(--ink)" strokeWidth={3} pointerEvents="none" />)}
    </svg>
  );
}
