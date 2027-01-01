"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { uid } from "@/lib/actions";
import { backend, LOCAL_KEY, nextBatch } from "@/lib/data/backend";
import { todayIn } from "@/lib/dates";
import { allNewUnlocks, awardRank, readUnlock } from "@/lib/personal-awards";
import { applyOps, invertPatches, type Op } from "@/lib/ops";
import type { ISODate, Workspace } from "@/lib/types";
import { readTheme } from "@/lib/theme";
import { applyTheme, deviceTheme, savesOwn } from "../theme";
import { Button } from "../ui";
import { Stamp } from "./stamp";

export interface Toast { id: string; text: string; undo?: () => void; award?: string; more?: number }
interface CommitOptions { message?: string; undo?: boolean }
interface Ctx {
  ws: Workspace;
  today: ISODate;
  commit: (ops: Op[], options?: CommitOptions) => void;
  notify: (text: string) => void;
  sync: "saved" | "saving" | "error";
  signOut: () => Promise<void>;
}
const Context = createContext<Ctx | null>(null);
export function useWorkspace() {
  const c = useContext(Context);
  if (!c) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return c;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [failed, setFailed] = useState(false);
  const [sync, setSync] = useState<Ctx["sync"]>("saved");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [now, setNow] = useState(() => new Date());
  const latest = useRef<Workspace | null>(null);
  const queue = useRef<Op[]>([]);
  const busy = useRef(false);

  const apply = useCallback((next: Workspace) => {
    latest.current = next;
    setWs(next);
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await backend.load();
      if (!data) router.replace("/login");
      else {
        setFailed(false);
        apply(data);
      }
    } catch (e) {
      console.error("Could not load your plan", e);
      setFailed(true);
    }
  }, [apply, router]);

  useEffect(() => {
    // Reading from storage or the network has to wait until the browser takes over.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /** Sends queued writes in order. A failure stops the queue and keeps everything for a retry. */
  const flush = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSync("saving");
    try {
      while (queue.current.length) {
        const n = nextBatch(queue.current);
        await backend.write(queue.current.slice(0, n));
        queue.current.splice(0, n);
      }
      setSync("saved");
    } catch (e) {
      console.error("Could not save", e);
      setSync("error");
    } finally {
      busy.current = false;
    }
  }, []);

  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = uid();
    setToasts((all) => [...all.slice(-2), { id, ...t }]);
    setTimeout(() => dismiss(id), t.award ? 9000 : t.undo ? 8000 : 4000);
  }, [dismiss]);
  const notify = useCallback((text: string) => push({ text }), [push]);

  const commit = useCallback((ops: Op[], { message, undo }: CommitOptions = {}) => {
    const before = latest.current;
    if (!before || !ops.length) return;
    const send = (list: Op[]) => {
      apply(applyOps(latest.current!, list));
      queue.current.push(...list);
      void flush();
    };
    send(ops);
    if (message) push({ text: message, undo: undo ? () => send(invertPatches(before, ops)) : undefined });
  }, [apply, flush, push]);

  const timezone = ws?.profile.timezone ?? "UTC";
  const today = useMemo(() => todayIn(timezone, now), [timezone, now]);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  // The account's look wins over whatever this device last showed.
  const { theme_mode: mode, theme_scheme: scheme, theme_custom: own } = ws?.profile ?? {};
  useEffect(() => {
    if (mode === undefined) return;
    const show = () => {
      const here = deviceTheme();
      // Until the database can hold someone's own colours, they live on the device and mustn't be painted over.
      applyTheme(!savesOwn(own) && here.scheme === "custom" ? { ...here, mode: readTheme(mode, scheme).mode } : readTheme(mode, scheme, own));
    };
    show();
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    device.addEventListener("change", show);
    return () => device.removeEventListener("change", show);
  }, [mode, scheme, own]);

  // Stamp awards as soon as the records justify them.
  useEffect(() => {
    if (!ws || latest.current !== ws) return;
    const unlocks = allNewUnlocks(ws, today);
    if (!unlocks.length) return;
    commit(unlocks.map((u) => ({ t: "insert", table: "achievement_unlocks", row: { id: uid(), ...u } })));
    // A few are named one by one. Many at once share one message.
    const [top, ...others] = [...unlocks].sort((a, b) => awardRank(a.key) - awardRank(b.key));
    const news = others.length < 3 ? unlocks : [top];
    news.forEach((u) => push({ text: readUnlock(u).name, award: u.key, more: news === unlocks ? undefined : others.length }));
  }, [ws, today, commit, push]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => queue.current.length && e.preventDefault();
    const other = (e: StorageEvent) => backend.mode === "local" && e.key === LOCAL_KEY && void load();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("storage", other);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("storage", other);
    };
  }, [load]);

  const signOut = useCallback(async () => {
    try {
      await backend.signOut();
      latest.current = null;
      router.replace("/");
      router.refresh();
    } catch {
      notify("Couldn't log out. Check your connection and try again.");
    }
  }, [notify, router]);

  const value = useMemo(() => (ws ? { ws, today, commit, notify, sync, signOut } : null), [ws, today, commit, notify, sync, signOut]);

  if (failed)
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <div className="max-w-md border-2 border-ink bg-panel p-8">
          <h1 className="display text-4xl">Your plan didn&apos;t load</h1>
          <p className="mt-3">Nothing has been lost. Check your connection, then try again.</p>
          <Button className="mt-6" onClick={load}>Try again</Button>
        </div>
      </main>
    );
  // The callbacks in here read refs only when called, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  if (!value) return <LoadingScreen />;

  return (
    <Context value={value}>
      {children}
      {sync === "error" && (
        <div role="alert" className="fixed inset-x-0 top-0 z-50 flex flex-wrap items-center gap-3 border-b-2 border-ink bg-accent px-4 py-2">
          <strong className="mr-auto">Your latest changes aren&apos;t saved yet.</strong>
          <Button size="sm" onClick={flush}>Save again</Button>
          <Button size="sm" variant="outline" onClick={() => { queue.current = []; setSync("saved"); void load(); }}>
            Go back to last save
          </Button>
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed print:hidden bottom-20 right-4 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 lg:bottom-6 lg:right-6">
        {toasts.map((t) => (
          <div key={t.id} className="rise pointer-events-auto flex items-center gap-3 border-2 border-ink bg-coal px-4 py-3 text-paper">
            {t.award && <Stamp id={t.award} unlocked className="size-16 shrink-0" />}
            <div className="min-w-0 flex-1 break-words">{t.award ? <><p>{t.more ? `${t.more + 1} awards unlocked` : "Award unlocked"}</p><p className="font-bold">{t.text}{t.more && `, and ${t.more} more`}</p>
              {t.more && <Link href="/achievements" onClick={() => dismiss(t.id)} className="font-semibold text-accent underline underline-offset-4">See them all</Link>}</> : t.text}</div>
            {t.undo && (
              <button className="font-semibold text-accent underline underline-offset-4" onClick={() => { t.undo!(); dismiss(t.id); }}>Undo</button>
            )}
          </div>
        ))}
      </div>
    </Context>
  );
}

const WALL = [3, 2, 1, 0].flatMap((row) => (row % 2 ? [[1, 42], [45, 42], [89, 42], [133, 42]] : [[1, 20], [23, 42], [67, 42], [111, 42], [155, 20]]).map(([x, w]) => [x, row * 20 + 1, w]));
export function LoadingScreen() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div>
        {/* A small wall, laid brick by brick until the plan is ready. */}
        <svg viewBox="0 0 176 80" aria-hidden className="w-44">{WALL.map(([x, y, w], i) => <rect key={i} x={x} y={y} width={w} height={17} fill={i % 7 === 3 ? "var(--accent)" : "var(--mark)"} className="laying" style={{ animationDelay: `${i * 70}ms` }} />)}</svg>
        <p className="display mt-5 text-3xl">Opening your plan</p>
      </div>
    </div>
  );
}
