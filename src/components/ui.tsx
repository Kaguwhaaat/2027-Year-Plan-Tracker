"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import {
  createContext, useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type ButtonHTMLAttributes, type ComponentProps, type FormEvent, type ReactNode,
} from "react";
import type { z } from "@/lib/zod";
import type { Progress } from "@/lib/progress";
import { hue, inkOn, PALETTE } from "@/lib/theme";
import { Art, type PageArt } from "./page-art";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const VARIANT = {
  primary: "bg-main text-white border-ink hover:bg-main-deep",
  ink: "bg-ink text-paper border-ink hover:bg-main-deep",
  accent: "bg-accent text-ink border-ink hover:bg-ink hover:text-accent",
  outline: "bg-transparent text-ink border-ink hover:bg-ink hover:text-paper",
  ghost: "border-transparent hover:border-ink",
};
const SIZE = { sm: "min-h-9 px-3 text-sm", md: "min-h-11 px-4", lg: "min-h-14 px-6 text-lg" };
type ButtonStyle = { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE };
const buttonClass = ({ variant = "primary", size = "md" }: ButtonStyle, extra?: string) =>
  cx("inline-flex items-center justify-center gap-2 border-2 font-semibold disabled:opacity-50", variant !== "ghost" && "press", size === "lg" && "press-deep", VARIANT[variant], SIZE[size], extra);

export function Button({ variant, size, className, type = "button", ...p }: ButtonStyle & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...p} />;
}
export function ButtonLink({ variant, size, className, ...p }: ButtonStyle & ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant, size }, className as string)} {...p} />;
}
export function IconButton({ label, className, ...p }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" aria-label={label} title={label} className={cx("grid size-10 shrink-0 place-items-center border-2 border-transparent transition-[border-color,scale] duration-100 hover:border-ink active:scale-90 disabled:opacity-40", className)} {...p} />;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // A layout effect, so close() runs while the dialog is still in the page and the browser can return focus to the opener.
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      // React's autoFocus fires before the dialog opens, so start on the content's first control here, not the close button.
      d.querySelector<HTMLElement>("[data-content] :is(input:not([type=hidden]), select, textarea, button)")?.focus();
    }
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-labelledby={id}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}
      className={cx("rise m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto border-3 border-ink bg-paper p-0 text-ink", wide ? "max-w-2xl" : "max-w-lg")}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b-2 border-ink bg-accent px-5 py-2.5">
        <h2 id={id} className="display text-2xl">{title}</h2>
        <IconButton label="Close" onClick={onClose}><X /></IconButton>
      </div>
      <div className="p-5" data-content>{children}</div>
    </dialog>
  );
}
export function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={onClose} autoFocus>Keep it</Button>
        <Button onClick={() => { onClose(); onConfirm(); }}>{action}</Button>
      </div>
    </Modal>
  );
}

const never = () => () => {};
/** False in server-rendered HTML and until React has taken over the page. */
const useReady = () => useSyncExternalStore(never, () => true, () => false);

/* Forms: one schema per form, errors shown on the field they belong to. */
const Errors = createContext<Record<string, string>>({});
export function Form<S extends z.ZodType>({ schema, onValid, children, className }: {
  schema: S; onValid: (v: z.output<S>) => void | string | Promise<void | string>; children: ReactNode; className?: string;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const ready = useReady();
  const ref = useRef<HTMLFormElement>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const raw: Record<string, unknown> = {};
    for (const k of new Set(fd.keys())) raw[k] = k.endsWith("[]") ? fd.getAll(k) : fd.get(k);
    const r = schema.safeParse(raw);
    if (!r.success) {
      const next: Record<string, string> = {};
      for (const i of r.error.issues) next[String(i.path[0] ?? "form")] ??= i.message;
      setErrors(next);
      const first = Object.keys(next)[0];
      ref.current?.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    const problem = await onValid(r.data);
    setBusy(false);
    if (problem) setErrors({ form: problem });
  };
  return (
    <div className="@container"><form
      // Before React is ready the browser would submit the form itself. The fields stay locked until then, and
      // "post" makes sure a password could never end up in the address bar.
      ref={ref} method="post" noValidate onSubmit={submit} aria-busy={busy} className={cx("grid gap-4", className)}
      onInput={(e) => {
        const n = (e.target as HTMLInputElement).name;
        if (errors[n]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== n)));
      }}
    >
      <Errors value={errors}>
        {errors.form && <p role="alert" className="border-2 border-main bg-panel px-3 py-2 font-medium text-danger-ink">{errors.form}</p>}
        <fieldset disabled={busy || !ready} className="contents">{children}</fieldset>
      </Errors>
    </form></div>
  );
}
type FieldProps = { label: string; name: string; hint?: string; className?: string };
function Field({ label, name, hint, className, children }: FieldProps & { children: (a: { id: string; name: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  const error = useContext(Errors)[name];
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {children({ id, name, "aria-invalid": Boolean(error), "aria-describedby": error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={cx("mt-1 text-sm", error ? "font-medium text-danger-ink" : "text-muted")}>{error ?? hint}</p>}
    </div>
  );
}
export function TextField({ label, name, hint, className, ...p }: FieldProps & Omit<ComponentProps<"input">, "name">) {
  return <Field {...{ label, name, hint, className }}>{(a) => <input className="input" {...a} {...p} />}</Field>;
}
export function AreaField({ label, name, hint, className, ...p }: FieldProps & Omit<ComponentProps<"textarea">, "name">) {
  return <Field {...{ label, name, hint, className }}>{(a) => <textarea className="input" rows={3} {...a} {...p} />}</Field>;
}
export function SelectField({ label, name, hint, className, options, ...p }: FieldProps & { options: { value: string; label: string }[] } & Omit<ComponentProps<"select">, "name">) {
  return (
    <Field {...{ label, name, hint, className }}>
      {(a) => <select className="input" {...a} {...p}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
    </Field>
  );
}

const chip = "relative grid size-10 cursor-pointer place-items-center border-2 border-ink has-checked:outline-3 has-checked:outline-offset-2 has-checked:outline-ink has-focus-visible:outline-3 has-focus-visible:outline-mark";
/** The scheme in use, the palette, or any colour at all. What is saved is the colour itself, so it stays if the scheme changes. */
export function ColorField({ label, name, value, inherit }: { label: string; name: string; value?: string | null; inherit?: string }) {
  const [picked, setPicked] = useState((value ?? "").toUpperCase());
  const [scheme] = useState(() => {
    const now = getComputedStyle(document.documentElement);
    return [["--main", "Scheme's main colour"], ["--accent", "Scheme's accent"]].map(([role, title]) => ({ value: now.getPropertyValue(role).trim().toUpperCase(), label: title }));
  });
  const ready = [...scheme, ...PALETTE.filter((c) => !scheme.some((s) => s.value === c.value))];
  const listed = picked === "" || ready.some((c) => c.value === picked);
  const [mixed, setMixed] = useState(listed ? "#1F8FBF" : picked);
  const swatch = (v: string, title: string) => (
    <label key={v || "auto"} title={title} className={chip} style={{ background: v ? hue(v) : "var(--panel)", color: v ? inkOn(v) : undefined }}>
      <input type="radio" name={name} value={v} checked={picked === v} onChange={() => setPicked(v)} className="sr-only" aria-label={title} />
      {picked === v ? <Check className="size-5" strokeWidth={3.5} aria-hidden /> : !v && <span aria-hidden className="text-xs">Auto</span>}
    </label>
  );
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">{inherit && swatch("", inherit)}{ready.map((c) => swatch(c.value, c.label))}</div>
      <div className="mt-3 flex items-center gap-3">
        <input type="color" aria-label="Mix any colour" value={mixed.toLowerCase()} onChange={(e) => { const v = e.target.value.toUpperCase(); setMixed(v); setPicked(v); }}
          className={cx("swatch h-10 w-16 border-2 border-ink", !listed && "outline-3 outline-offset-2 outline-ink")} />
        {!listed && <input type="hidden" name={name} value={picked} />}
        <p className="text-sm">{listed ? "Or mix any colour" : <>Your own colour, <span className="data">{picked}</span></>}</p>
      </div>
    </fieldset>
  );
}

export function ProgressBar({ percent, label }: { percent: number | null; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}
      aria-valuetext={percent === null ? "Nothing to measure yet" : `${percent}%`} className="coursed hatch relative h-5 border-2 border-ink bg-field">
      <div className={cx("filling h-full", percent === 100 ? "bg-accent" : "bg-mark")} style={{ width: `${percent ?? 0}%` }} />
    </div>
  );
}
export function ProgressReadout({ p, title }: { p: Progress; title: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <span className="display text-3xl">{p.percent === null ? "No data" : `${p.percent}%`}{p.percent !== null && <span className="ml-1.5 font-sans text-sm normal-case">{p.word}</span>}</span>
        <span className="data text-right">{p.detail}{p.over > 0 && <strong className="ml-2 bg-accent px-1">+{Math.round(p.over * 100) / 100} extra</strong>}</span>
      </div>
      <ProgressBar percent={p.percent} label={`${title}: ${p.word}`} />
    </div>
  );
}
export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "ink" | "yellow" | "red" }) {
  const t = { plain: "border-ink", ink: "border-ink bg-ink text-paper", yellow: "border-ink bg-accent", red: "border-danger bg-danger text-white" }[tone];
  return <span className={cx("data inline-flex items-center border-[1.5px] px-1.5 leading-5 whitespace-nowrap", t)}>{children}</span>;
}
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="hatch border-3 border-dashed border-ink p-1.5">
      <div className="bg-paper p-6">
        <h3 className="display text-2xl">{title}</h3>
        <p className="mt-1.5 max-w-prose">{children}</p>
        {action && <div className="mt-4 flex flex-wrap gap-3">{action}</div>}
      </div>
    </div>
  );
}
export function CheckBox({ checked, onChange, label, disabled, stamp }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; stamp?: string }) {
  // Only a tick made here is stamped. One that was already there when the page opened stays quiet.
  const [hit, setHit] = useState(false);
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => { setHit(!checked); onChange(!checked); }}
      className={cx("relative grid size-9 shrink-0 place-items-center border-2 border-ink transition-colors disabled:opacity-40", checked ? "bg-accent" : "bg-field hover:bg-shade", checked && hit && "struck")}>
      {stamp && checked && hit && <span aria-hidden className="stamped display absolute top-1/2 left-full z-10 ml-3 border-3 border-ink bg-accent px-2.5 py-1 text-2xl">{stamp}</span>}
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="square" aria-hidden>
        <path d="M5 13l5 5L19 7" pathLength={1} strokeDasharray={1} strokeDashoffset={checked ? 0 : 1} className="transition-[stroke-dashoffset] duration-200" opacity={checked ? 1 : 0} />
      </svg>
    </button>
  );
}
export function Switcher<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full overflow-x-auto border-2 border-ink bg-panel">
      {options.map((o, i) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx("min-h-10 px-4 font-medium whitespace-nowrap -outline-offset-4", i > 0 && "border-l-2 border-ink", value === o.value ? "bg-ink text-paper" : "hover:bg-shade")}>{o.label}</button>
      ))}
    </div>
  );
}
/** The bar at the top of a page: a slab with its name, its drawing, then its buttons. `color` is a category's own. */
export function PageHeader({ title, intro, children, art, tone = "main", color, kicker }: {
  title: string; intro?: ReactNode; children?: ReactNode; art: PageArt; tone?: "main" | "accent"; color?: string; kicker?: ReactNode;
}) {
  return (
    <header className="-mx-4 mb-4 shrink-0 border-b-4 border-ink sm:-mx-6 lg:mb-5 lg:flex">
      <div className={cx("relative flex min-w-0 flex-1 flex-col justify-center overflow-hidden px-4 py-2.5 sm:px-6 lg:min-h-18", !children ? "lg:pr-32" : title.length > 24 ? "2xl:pr-32" : "xl:pr-32", !color && (tone === "main" ? "bg-main text-white" : "bg-accent text-ink"))}
        style={color ? { background: hue(color), color: inkOn(color) } : undefined}>
        <Art name={art} className={!children ? "lg:block" : title.length > 24 ? "2xl:block" : "xl:block"} />
        {kicker}
        <h1 title={title.length > 40 ? title : undefined} className={cx("display cut break-words", title.length > 40 ? "line-clamp-2 text-xl xl:text-2xl" : title.length > 24 ? "text-2xl 2xl:text-3xl" : "text-3xl xl:text-4xl")}>{title}</h1>
        {intro && <p className="mt-1 text-sm font-medium">{intro}</p>}
      </div>
      {children && <div className="head-buttons flex flex-wrap content-center items-center gap-1.5 border-ink bg-panel px-4 py-2 max-lg:border-t-4 sm:gap-2 sm:px-6 lg:max-w-[62%] lg:border-l-4 lg:px-5">{children}</div>}
    </header>
  );
}
export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-3">
        <h2 className="display bg-ink px-2.5 py-1.5 text-xl text-paper">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
