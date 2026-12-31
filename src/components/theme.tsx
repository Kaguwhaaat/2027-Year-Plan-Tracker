"use client";

import { useState } from "react";
import { backend } from "@/lib/data/backend";
import { barColors, MODES, readTheme, SCHEMES, THEME_COOKIE, themeToCookie, type Theme } from "@/lib/theme";
import { useWorkspace } from "./app/workspace-provider";
import { cx } from "./ui";

/** Changes the page now, and leaves a cookie so the server sends the next one in the same colours. */
export function applyTheme(t: Theme) {
  Object.assign(document.documentElement.dataset, { mode: t.mode, scheme: t.scheme });
  document.cookie = `${THEME_COOKIE}=${themeToCookie(t)}; path=/; max-age=31536000; samesite=lax`;
  const bar = barColors(t).find((c) => !c.media || window.matchMedia(c.media).matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => bar && m.setAttribute("content", bar.color));
}

const option = "relative flex cursor-pointer border-2 border-ink bg-panel hover:bg-shade has-checked:outline-4 has-checked:outline-offset-2 has-checked:outline-mark has-focus-visible:bg-shade";

export function ThemePicker() {
  const { ws, commit } = useWorkspace();
  const p = ws.profile;
  // An account whose database hasn't had the theme update can't store this, so it stays on the device.
  const canSave = backend.mode === "local" || p.theme_mode !== undefined;
  const [here, setHere] = useState(() => readTheme(document.documentElement.dataset.mode, document.documentElement.dataset.scheme));
  const theme = p.theme_mode === undefined ? here : readTheme(p.theme_mode, p.theme_scheme);
  const choose = (change: Partial<Theme>) => {
    const next = { ...theme, ...change };
    applyTheme(next);
    setHere(next);
    if (canSave) commit([{ t: "profile", patch: { theme_mode: next.mode, theme_scheme: next.scheme } }]);
  };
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
        <div className="grid gap-4 sm:grid-cols-2">{SCHEMES.map((s) => (
          <label key={s.value} className={cx(option, "flex-col")}>
            <span data-scheme={s.value} aria-hidden className="flex h-20 border-b-2 border-ink bg-paper text-ink">
              <span className="display grid w-24 place-items-center bg-main text-4xl text-white">27</span><span className="w-10 bg-accent" /><span className="w-5 bg-coal" />
              <span className="blueprint grid flex-1 content-center gap-1.5 px-3"><span className="h-2.5 w-full bg-mark" /><span className="h-2.5 w-2/3 bg-mark" /><span className="h-2.5 w-1/3 bg-accent" /></span>
            </span>
            <span className="flex items-center gap-2 px-4 py-2.5">
              <input type="radio" name="theme_scheme" value={s.value} checked={theme.scheme === s.value} onChange={() => choose({ scheme: s.value })} className="size-4 accent-(--mark)" />
              <span><span className="font-semibold">{s.label}</span><span className="block text-sm">{s.about}</span></span>
            </span>
          </label>
        ))}</div>
      </fieldset>
      <p className="max-w-prose text-sm">{canSave ? (backend.mode === "local" ? "Saved in this browser as you choose." : "Saved to your account as you choose, so it follows you to other devices.") : "Saved on this device only for now. To save it to your account, run the theme update on your database."} Reports always print on light paper.</p>
    </div>
  );
}
