/** Which tab a key moves to, going round at the ends, or null when the key isn't for tabs. */
export function tabForKey(ids: string[], at: string, key: string): string | null {
  const i = ids.indexOf(at), n = ids.length;
  const to = key === "ArrowRight" ? (i + 1) % n : key === "ArrowLeft" ? (i - 1 + n) % n : key === "Home" ? 0 : key === "End" ? n - 1 : -1;
  return ids[to] ?? null;
}

const FAR = 56, EDGE = 24;
/** Which tab a finger moved to. It has to go clearly sideways, and the edges belong to the phone's own back gesture. Swiping stops at the ends. */
export function tabForSwipe(ids: string[], at: string, s: { dx: number; dy: number; startX: number; width: number }): string | null {
  if (Math.abs(s.dx) < FAR || Math.abs(s.dx) < 2 * Math.abs(s.dy) || s.startX < EDGE || s.startX > s.width - EDGE) return null;
  return ids[ids.indexOf(at) + (s.dx < 0 ? 1 : -1)] ?? null;
}
