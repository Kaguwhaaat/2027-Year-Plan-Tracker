import type { SlideKey } from "@/lib/reports";
import { notesAt, SLIDE_STEPS, STEP_SECONDS, type Note } from "@/lib/score";

const ROOT = 55; // A1
const hz = (semitones: number, octave = 0) => ROOT * 2 ** (semitones / 12 + octave);

/**
 * Plays the score with sounds made on the spot by the browser: no recordings, no downloads, nothing licensed.
 * Notes are booked slightly ahead on the audio clock, so a busy page can't make the beat stumble.
 */
export class Soundtrack {
  private ctx: AudioContext | null = null;
  private master!: AudioNode;
  private noise!: AudioBuffer;
  private bus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private step = 0;
  private nextAt = 0;

  constructor(private tune: (number | null)[]) {}

  /** Starts a slide on a fresh downbeat. A slide that moves on by itself plays four bars; one that waits keeps looping. */
  cut(key: SlideKey, loop: boolean) {
    const ctx = this.open();
    if (!ctx) return;
    void ctx.resume();
    clearInterval(this.timer);
    const now = ctx.currentTime + 0.03;
    // Moving on by itself, the last slide's bars have just run out: carry straight on in time.
    const start = this.step >= SLIDE_STEPS && Math.abs(this.nextAt - now) < 0.2 ? Math.max(now, this.nextAt) : now;
    this.bus?.gain.setTargetAtTime(0, start, 0.01);
    this.bus = ctx.createGain();
    this.bus.connect(this.master);
    this.step = 0;
    this.nextAt = start;
    if (key !== "words") this.slam(start);
    const book = () => {
      if (this.nextAt < ctx.currentTime - 0.3) this.nextAt = ctx.currentTime + 0.03; // back from sleep: don't rush to catch up
      while (this.nextAt < ctx.currentTime + 0.12 && (loop || this.step < SLIDE_STEPS)) {
        for (const n of notesAt(this.step, key, this.tune)) this.play(n, this.nextAt);
        this.step++;
        this.nextAt += STEP_SECONDS;
      }
    };
    book();
    this.timer = setInterval(book, 30);
  }
  /** A short crack for something turned over or torn. */
  hit() {
    if (this.ctx?.state !== "running" || !this.bus) return;
    const at = this.ctx.currentTime;
    this.hiss("bandpass", 3200, 500, at, 0.18, this.envelope(at, 0.6, 0.18));
  }
  hush() {
    clearInterval(this.timer);
    this.step = 0;
    void this.ctx?.suspend();
  }
  close() {
    clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
    this.bus = null;
  }

  private open() {
    if (this.ctx || typeof AudioContext === "undefined") return this.ctx;
    const ctx = (this.ctx = new AudioContext());
    const volume = ctx.createGain(), glue = ctx.createDynamicsCompressor();
    volume.gain.value = 0.4;
    glue.threshold.value = -14;
    glue.ratio.value = 6;
    volume.connect(glue).connect(ctx.destination);
    this.master = volume;
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  /** A gain that jumps to `peak` and dies away over `length`. */
  private envelope(at: number, peak: number, length: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    g.connect(this.bus!);
    return g;
  }
  private tone(type: OscillatorType, from: number, to: number, at: number, length: number, out: AudioNode) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length * 0.5);
    o.connect(out);
    o.start(at);
    o.stop(at + length + 0.02);
  }
  private hiss(kind: BiquadFilterType, from: number, to: number, at: number, length: number, out: AudioNode) {
    const s = this.ctx!.createBufferSource(), f = this.filter(kind, from, to, at, length);
    s.buffer = this.noise;
    s.loop = true;
    s.connect(f).connect(out);
    s.start(at, Math.random() * 0.5);
    s.stop(at + length + 0.02);
  }
  private filter(kind: BiquadFilterType, from: number, to: number, at: number, length: number) {
    const f = this.ctx!.createBiquadFilter();
    f.type = kind;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    return f;
  }
  /** The concrete landing that marks each cut. */
  private slam(at: number) {
    this.tone("sine", 90, 28, at, 0.6, this.envelope(at, 0.9, 0.6));
    this.hiss("lowpass", 2400, 120, at, 0.35, this.envelope(at, 0.5, 0.35));
  }
  private play({ voice, pitch, gain }: Note, at: number) {
    switch (voice) {
      case "kick": return this.tone("sine", 160, 44, at, 0.26, this.envelope(at, gain, 0.26));
      case "clap": return this.hiss("bandpass", 1900, 1100, at, 0.16, this.envelope(at, gain, 0.16));
      case "hat": return this.hiss("highpass", 8500, 7000, at, 0.05, this.envelope(at, gain * 0.5, 0.05));
      case "riser": {
        const g = this.ctx!.createGain(), length = STEP_SECONDS * 16;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(gain * 0.5, at + length * 0.95);
        g.gain.linearRampToValueAtTime(0, at + length);
        g.connect(this.bus!);
        return this.hiss("bandpass", 300, 5000, at, length, g);
      }
      case "bass": {
        const f = this.filter("lowpass", 1100, 140, at, 0.2);
        f.Q.value = 6;
        f.connect(this.envelope(at, gain * 0.6, 0.22));
        return this.tone("sawtooth", hz(pitch), hz(pitch), at, 0.22, f);
      }
      case "stab": {
        const f = this.filter("bandpass", 1600, 500, at, 0.4);
        f.connect(this.envelope(at, gain, 0.4));
        for (const semi of [0, 7, 10.15]) this.tone("square", hz(pitch + semi, 2), hz(pitch + semi, 2), at, 0.4, f);
        return;
      }
      case "lead": {
        const f = this.filter("lowpass", 3200, 700, at, 0.3);
        f.connect(this.envelope(at, gain * 0.35, 0.3));
        return this.tone("square", hz(pitch, 3), hz(pitch, 3), at, 0.3, f);
      }
    }
  }
}
