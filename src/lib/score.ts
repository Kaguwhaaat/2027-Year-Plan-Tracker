import type { SlideKey } from "./reports";

/* The story's soundtrack, as notes on paper. `components/report/music.ts` plays it. ------------ */
export const BPM = 132;
export const STEPS_PER_BAR = 16;
/** One slide lasts four bars, so every cut lands on a downbeat. */
export const SLIDE_STEPS = STEPS_PER_BAR * 4;
export const STEP_SECONDS = 60 / BPM / 4;
export const SLIDE_SECONDS = SLIDE_STEPS * STEP_SECONDS;

export type Voice = "kick" | "clap" | "hat" | "bass" | "stab" | "lead" | "riser";
export interface Note { voice: Voice; /** Semitones above the root. */ pitch: number; gain: number }

/** How full the arrangement is, from 0 (a low hum behind your own words) to 3. */
export const ENERGY: Record<SlideKey, 0 | 1 | 2 | 3> = {
  cover: 1, things: 3, activity: 2, habits: 3, streak: 3, busiest: 1, finished: 2, categories: 3, hours: 1, moved: 2, awards: 3, words: 0, summary: 3,
};

const SCALE = [0, 3, 5, 7, 10, 12]; // minor pentatonic: any two notes sit well together
/**
 * The tune is the period's own activity: one note per week or month, higher when more was done, a rest when nothing was.
 * Months still to come aren't played.
 */
export function riff(values: (number | null)[]): (number | null)[] {
  const known = values.filter((v) => v !== null);
  const top = Math.max(0, ...known);
  if (!top) return [0];
  return known.map((v) => (v === 0 ? null : SCALE[Math.min(SCALE.length - 1, Math.round((v / top) * (SCALE.length - 1)))]));
}

/** What sounds on one sixteenth-note. */
export function notesAt(step: number, key: SlideKey, tune: (number | null)[]): Note[] {
  const energy = ENERGY[key];
  const inBar = step % STEPS_PER_BAR, bar = Math.floor(step / STEPS_PER_BAR) % 4;
  const at = tune[Math.floor(step / 2) % tune.length];
  const out: Note[] = [];
  const play = (voice: Voice, gain: number, pitch = 0) => out.push({ voice, pitch, gain });
  if (energy === 0) {
    if (inBar === 0) play("bass", 0.35);
    return out;
  }
  if (inBar % 4 === 0) play("kick", 1);
  if (energy > 1 && bar === 3 && inBar === 14) play("kick", 0.7);
  if (energy > 1 && inBar % 8 === 4) play("clap", 0.7);
  if (inBar % 4 === 2) play("hat", 0.6);
  else if (energy === 3) play("hat", 0.22);
  if (step % 2 === 0 && inBar % 4 !== 0 && at !== null) play("bass", 0.7, at);
  if (energy > 1 && inBar === 0 && bar % 2 === 0) play("stab", 0.5, tune[0] ?? 0);
  if (key === "activity" && step % 4 === 0) {
    const n = tune[(step / 4) % tune.length];
    if (n !== null) play("lead", 0.6, n);
  }
  if (bar === 3 && inBar === 0) play("riser", 0.4);
  return out;
}
