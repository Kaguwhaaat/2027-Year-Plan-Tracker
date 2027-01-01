"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { backend } from "@/lib/data/backend";
import { isHex } from "@/lib/colour";
import { barColors, makeScheme, MODES, ownCss, ownToText, readTheme, SCHEMES, START, THEME_COOKIE, themeFromCookie, themeToCookie, type Own, type Scheme, type Theme } from "@/lib/theme";
import { useWorkspace } from "./app/workspace-provider";
import { Button, cx } from "./ui";

/** What this browser last showed. */
export const deviceTheme = () => themeFromCookie(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`))?.[1]);
/** An account whose database hasn't had the own-scheme update has no such column, so nothing may be sent to it. */
export const savesOwn = (column: string | null | undefined) => backend.mode === "local" || column !== undefined;

/** Changes the page now, and leaves a cookie so the server sends the next one in the same colours. */
export function applyTheme(t: Theme) {
  const sheet = document.getElementById("own-colours");
  if (sheet) sheet.textContent = ownCss(t.own);
  Object.assign(document.documentElement.dataset, { mode: t.mode, scheme: t.scheme });
  document.cookie = `${THEME_COOKIE}=${themeToCookie(t)}; path=/; max-age=31536000; samesite=lax`;
  const bar = barColors(t).find((c) => !c.media || window.matchMedia(c.media).matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => bar && m.setAttribute("content", bar.color));
}

const option = "relative flex cursor-pointer border-2 border-ink bg-panel hover:bg-shade has-checked:outline-4 has-checked:outline-offset-2 has-checked:outline-mark has-focus-visible:bg-shade";
const asStyle = (own: Own) => Object.fromEntries(Object.entries(makeScheme(own).light).map(([k, v]) => [`--${k}`, v])) as CSSProperties;

export function ThemePicker() {
  const { ws, commit } = useWorkspace();
  const p = ws.profile;
  // An account whose database hasn't had the theme update can't store this, so it stays on the device.
  const canSave = backend.mode === "local" || p.theme_mode !== undefined;
  const canSaveOwn = canSave && savesOwn(p.theme_custom);
  const [here, setHere] = useState(deviceTheme);
  const saved = readTheme(p.theme_mode, p.theme_scheme, p.theme_custom);
  const theme: Theme = p.theme_mode === undefined ? here : !canSaveOwn ? { ...saved, scheme: here.scheme === "custom" ? "custom" : saved.scheme, own: here.own } : saved;
  const save = (t: Theme) => {
    setHere(t);
    if (!canSave) return;
    // A scheme the account can't describe isn't sent, so other devices keep the last one they understand.
    const look = t.scheme === "custom" && !canSaveOwn ? {} : { theme_scheme: t.scheme };
    commit([{ t: "profile", patch: { theme_mode: t.mode, ...look, ...(canSaveOwn && t.own ? { theme_custom: ownToText(t.own) } : {}) } }]);
  };
  const choose = (change: Partial<Theme>) => {
    const next = { ...theme, ...change };
    applyTheme(next);
    save(next);
  };
  const own = theme.own ?? START[theme.scheme === "custom" ? "construction" : theme.scheme];
  const schemes: { value: Scheme; label: string; about: string }[] = [...SCHEMES, { value: "custom", label: "Your own", about: theme.own ? "The colours you mixed" : "Mix it from three colours" }];
  return (
    <div className="grid gap-6">
      <fieldset>
        <legend className="mb-2 font-semibold">Brightness</legend>
        <div className="flex flex-wrap gap-3">{MODES.map((m) => (
          <label key={m.value} className={cx(option, "min-h-11 items-center gap-2 px-4 font-medium")}>
            <input type="radio" name="theme_mode" value={m.value} checked={theme.mode === m.value} onChange={() => choose({ mode: m.value })} className="size-4 accent-(--mark)" />{m.label}
          </label>
        ))}</div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Colour scheme</legend>
        <div className="grid gap-4 sm:grid-cols-2">{schemes.map((s) => (
          <label key={s.value} className={cx(option, "flex-col")}>
            <span data-scheme={s.value === "custom" ? undefined : s.value} style={s.value === "custom" ? asStyle(own) : undefined} aria-hidden className="flex h-20 border-b-2 border-ink bg-paper text-ink">
              <span className="display grid w-24 place-items-center bg-main text-4xl text-white">27</span><span className="w-10 bg-accent" /><span className="w-5 bg-coal" />
              <span className="blueprint grid flex-1 content-center gap-1.5 px-3"><span className="h-2.5 w-full bg-mark" /><span className="h-2.5 w-2/3 bg-mark" /><span className="h-2.5 w-1/3 bg-accent" /></span>
            </span>
            <span className="flex items-center gap-2 px-4 py-2.5">
              <input type="radio" name="theme_scheme" value={s.value} checked={theme.scheme === s.value} onChange={() => choose(s.value === "custom" ? { scheme: "custom", own } : { scheme: s.value })} className="size-4 accent-(--mark)" />
              <span><span className="font-semibold">{s.label}</span><span className="block text-sm">{s.about}</span></span>
            </span>
          </label>
        ))}</div>
      </fieldset>
      {theme.scheme === "custom" && <Maker own={own} onShow={(o) => applyTheme({ ...theme, own: o })} onSave={(o) => save({ ...theme, own: o })} />}
      <p className="max-w-prose text-sm">{canSave && !canSaveOwn && theme.scheme === "custom" ? "Your own colours are saved on this device only for now. To save them to your account, run the own-scheme update on your database." : canSave ? (backend.mode === "local" ? "Saved in this browser as you choose." : "Saved to your account as you choose, so it follows you to other devices.") : "Saved on this device only for now. To save it to your account, run the theme update on your database."} Reports always print on light paper.</p>
    </div>
  );
}

const PARTS = [
  { key: "main", label: "Main", about: "Headers and buttons", moved: "Your main colour is shown a little darker, so white text reads on it." },
  { key: "accent", label: "Accent", about: "Highlights and ticks", moved: "Your accent is shown a little lighter, so dark text reads on it." },
  { key: "paper", label: "Background", about: "The page itself", moved: "Your background is shown paler, so small text and messages stand out. Dark mode has its own version." },
] as const;
/** Three colours, shown on the page as they are mixed and saved once the hand stops. */
function Maker({ own, onShow, onSave }: { own: Own; onShow: (o: Own) => void; onSave: (o: Own) => void }) {
  const [mix, setMix] = useState(own);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void }>(undefined);
  const change = (next: Own) => {
    setMix(next);
    onShow(next);
    clearTimeout(waiting.current?.timer);
    const send = () => { waiting.current = undefined; onSave(next); };
    waiting.current = { save: send, timer: setTimeout(send, 500) };
  };
  // Leaving the page straight after a change still saves it.
  useEffect(() => () => { clearTimeout(waiting.current?.timer); waiting.current?.save(); }, []);
  const made = makeScheme(mix).light;
  const moved = PARTS.filter((p) => made[p.key] !== mix[p.key].toLowerCase());
  return (
    <section aria-label="Mix your own scheme" className="panel grid gap-5 p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-3">{PARTS.map((p) => <Mixer key={p.key} label={p.label} about={p.about} value={mix[p.key]} onChange={(v) => change({ ...mix, [p.key]: v })} />)}</div>
      <div role="status" className="empty:hidden">{moved.length > 0 && <ul className="grid gap-1.5 border-l-8 border-accent pl-3 text-sm">{moved.map((p) => <li key={p.key}>{p.moved}</li>)}</ul>}</div>
      <div>
        <p className="mb-2 text-sm font-semibold">Start again from</p>
        <div className="flex flex-wrap gap-2">{SCHEMES.map((s) => <Button key={s.value} size="sm" variant="outline" onClick={() => change(START[s.value])}>{s.label}</Button>)}</div>
      </div>
    </section>
  );
}
function Mixer({ label, about, value, onChange }: { label: string; about: string; value: string; onChange: (v: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const wrong = typed !== null && !isHex(typed);
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">{label}</legend>
      <p className="mb-1.5 text-sm text-muted">{about}</p>
      <div className="flex">
        <input type="color" aria-label={`${label} colour`} value={value} onChange={(e) => { setTyped(null); onChange(e.target.value); }} className="swatch size-12 shrink-0 border-2 border-r-0 border-ink" />
        <input aria-label={`${label} colour code`} aria-invalid={wrong} className="input data min-w-0" spellCheck={false} autoCapitalize="off" maxLength={7} value={typed ?? value}
          onChange={(e) => { const v = e.target.value.trim(); const hex = (v.startsWith("#") ? v : `#${v}`).toLowerCase(); setTyped(v); if (isHex(hex)) { onChange(hex); setTyped(null); } }}
          onBlur={() => setTyped(null)} />
      </div>
      {wrong && <p className="mt-1 text-sm">Six letters or numbers, like #1f4fbf.</p>}
    </fieldset>
  );
}
