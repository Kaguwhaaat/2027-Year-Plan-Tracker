"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button, cx, IconButton } from "@/components/ui";
import { COLORS } from "@/lib/theme";
import { useWorkspace } from "@/components/app/workspace-provider";
import * as act from "@/lib/actions";
import { backend } from "@/lib/data/backend";
import type { Op } from "@/lib/ops";
import { PROGRESS_HELP, PROGRESS_LABEL } from "@/lib/progress";
import type { Frequency, ProgressType } from "@/lib/types";

const IDEAS = ["Personal development", "Education and career", "Health and wellbeing", "Relationships", "Personal projects", "Financial goals", "Creative development"];
const STEPS = ["Priorities", "Categories", "First goals", "Tracking", "Habits"];

export default function Onboarding() {
  const { ws, today, commit } = useWorkspace();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [priorities, setPriorities] = useState(() => [...ws.profile.priorities, "", "", ""].slice(0, 3));
  const [cats, setCats] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [goals, setGoals] = useState([{ title: "", category: "" }]);
  const [type, setType] = useState<ProgressType>(ws.profile.default_progress_type);
  const [habits, setHabits] = useState<{ name: string; frequency: Frequency; goal: string }[]>([{ name: "", frequency: "daily", goal: "" }]);

  const finish = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const first = !ws.profile.onboarded_at;
    commit([{ t: "profile", patch: { onboarded_at: ws.profile.onboarded_at ?? new Date().toISOString(), ...(first && tz ? { timezone: tz } : {}) } }]);
    router.push("/overview");
  };
  const advance = () => { if (step === STEPS.length - 1) finish(); else setStep(step + 1); };
  const addCustom = () => {
    const name = custom.trim().slice(0, 80);
    if (name && !cats.includes(name)) setCats([...cats, name]);
    setCustom("");
  };
  /** Each step saves as you leave it, so stopping halfway loses nothing. */
  const save = () => {
    let ops: Op[] = [];
    if (step === 0) ops = [{ t: "profile", patch: { priorities: priorities.map((p) => p.trim()).filter(Boolean) } }];
    if (step === 1) {
      const have = new Set(ws.categories.map((c) => c.name.toLowerCase()));
      const all = custom.trim() ? [...cats, custom.trim().slice(0, 80)] : cats;
      ops = all.filter((n) => !have.has(n.toLowerCase())).flatMap((name, i) => act.createCategory({ name, color: COLORS[(ws.categories.length + i) % COLORS.length].value }));
      setCats([]);
      setCustom("");
    }
    if (step === 2) {
      ops = goals.filter((g) => g.title.trim()).flatMap((g) => act.createGoal({ title: g.title.trim(), category_id: g.category || null, progress_type: type }, today));
      setGoals([{ title: "", category: "" }]);
    }
    if (step === 3) ops = [{ t: "profile", patch: { default_progress_type: type } }];
    if (step === 4)
      ops = habits.filter((h) => h.name.trim()).flatMap((h) => act.createHabit({ name: h.name.trim(), start_date: today, goal_id: h.goal || null },
        { frequency: h.frequency, weekdays: h.frequency === "weekdays" ? [1, 3, 5] : [], times_per_week: h.frequency === "weekly_target" ? 3 : null, interval_days: null }, today));
    commit(ops);
    advance();
  };

  const body: { title: string; intro: string; content: ReactNode }[] = [
    {
      title: "What matters most in 2027?", intro: "Name up to three priorities. They stay at the top of your overview.",
      content: priorities.map((p, i) => (
        <label key={i} className="flex items-center gap-4">
          <span className="display w-7 text-4xl text-mark" aria-hidden>{i + 1}</span><span className="sr-only">Priority {i + 1}</span>
          <input className="input text-lg" maxLength={120} value={p} placeholder={["Finish what I start", "", ""][i]} onChange={(e) => setPriorities(priorities.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      )),
    },
    {
      title: "Choose your categories", intro: "These become the main branches of your Year Map. You can rename or delete them at any time.",
      content: <>
        {ws.categories.length > 0 && <p>Already on your map: <strong>{ws.categories.map((c) => c.name).join(", ")}</strong></p>}
        <div className="flex flex-wrap gap-2">
          {[...IDEAS, ...cats.filter((c) => !IDEAS.includes(c))].filter((n) => !ws.categories.some((c) => c.name === n)).map((n) => (
            <button key={n} type="button" aria-pressed={cats.includes(n)} onClick={() => setCats((c) => (c.includes(n) ? c.filter((x) => x !== n) : [...c, n]))}
              className={cx("min-h-11 border-2 border-ink px-4 font-medium transition-colors", cats.includes(n) ? "bg-accent" : "bg-panel hover:bg-shade")}>{n}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <label className="flex-1"><span className="sr-only">Your own category</span><input className="input" value={custom} maxLength={80} placeholder="Add your own" onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} /></label>
          <Button variant="outline" onClick={addCustom}>Add category</Button>
        </div>
      </>,
    },
    {
      title: "Add your first goals", intro: "A name is enough for now. Dates, milestones and tasks can come later.",
      content: <>
        {goals.map((g, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <label className="min-w-52 flex-1"><span className="sr-only">Goal {i + 1}</span><input className="input" maxLength={160} value={g.title} placeholder={i === 0 ? "Read 12 books" : "Another goal"} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} /></label>
            <label className="w-52"><span className="sr-only">Category for goal {i + 1}</span>
              <select className="input" value={g.category} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}>
                <option value="">No category</option>{ws.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
            {goals.length > 1 && <IconButton label={`Remove goal ${i + 1}`} onClick={() => setGoals(goals.filter((_, j) => j !== i))}><X /></IconButton>}
          </div>
        ))}
        <Button variant="outline" className="justify-self-start" onClick={() => setGoals([...goals, { title: "", category: "" }])}><Plus className="size-4" />Add another goal</Button>
      </>,
    },
    {
      title: "How do you like to measure progress?", intro: "This is the starting choice for new goals. Each goal can use a different one.",
      content: <div role="radiogroup" aria-label="Measure progress by" className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(PROGRESS_LABEL) as ProgressType[]).map((t) => (
          <label key={t} className="cursor-pointer border-2 border-ink bg-panel p-4 has-checked:bg-accent has-focus-visible:outline-3">
            <input type="radio" name="type" className="sr-only" checked={type === t} onChange={() => setType(t)} />
            <strong className="block text-lg">{PROGRESS_LABEL[t]}</strong>{PROGRESS_HELP[t]}
          </label>
        ))}
      </div>,
    },
    {
      title: "Start a habit or two", intro: "Small, repeatable actions that move your goals forward. Optional.",
      content: <>
        {habits.map((h, i) => {
          const set = (p: Partial<typeof h>) => setHabits(habits.map((x, j) => (j === i ? { ...x, ...p } : x)));
          return (
            <div key={i} className="flex flex-wrap gap-2">
              <label className="min-w-52 flex-1"><span className="sr-only">Habit {i + 1}</span><input className="input" maxLength={160} value={h.name} placeholder="Read before bed" onChange={(e) => set({ name: e.target.value })} /></label>
              <label><span className="sr-only">How often</span><select className="input" value={h.frequency} onChange={(e) => set({ frequency: e.target.value as Frequency })}>
                <option value="daily">Every day</option><option value="weekdays">Mon, Wed, Fri</option><option value="weekly_target">3 times a week</option></select></label>
              {ws.goals.length > 0 && <label className="w-52"><span className="sr-only">Supports goal</span><select className="input" value={h.goal} onChange={(e) => set({ goal: e.target.value })}>
                <option value="">No linked goal</option>{ws.goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>}
            </div>
          );
        })}
        <Button variant="outline" className="justify-self-start" onClick={() => setHabits([...habits, { name: "", frequency: "daily", goal: "" }])}><Plus className="size-4" />Add another habit</Button>
      </>,
    },
  ];
  const s = body[step];
  return (
    <div className="blueprint flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-ink bg-paper px-6 py-4 sm:px-10">
        <Logo />
        <div className="flex flex-wrap gap-2">
          {backend.mode === "local" && !ws.goals.length && !ws.categories.length && <SampleButton />}
          <Button variant="outline" onClick={finish}>Skip setup</Button>
        </div>
      </header>
      <ol className="flex border-b-2 border-ink bg-paper" aria-label="Setup steps">
        {STEPS.map((n, i) => (
          <li key={n} aria-current={i === step ? "step" : undefined} className={cx("flex-1 border-ink px-3 py-2 text-sm font-medium not-last:border-r-2 sm:px-5", i === step ? "bg-accent" : i < step && "bg-ink text-paper")}>
            <span className="data mr-2">{i + 1}</span><span className="max-sm:sr-only">{n}</span>
          </li>
        ))}
      </ol>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 sm:py-16">
        <h1 className="display text-5xl sm:text-6xl">{s.title}</h1>
        <p className="mt-4 text-lg">{s.intro}</p>
        <form className="mt-8 grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          {s.content}
          <div className="mt-6 flex flex-wrap gap-3 border-t-2 border-ink pt-6">
            {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
            <span className="flex-1" />
            <Button variant="ghost" onClick={advance}>Skip this step</Button>
            <Button type="submit">{step === STEPS.length - 1 ? "Finish setup" : "Save and continue"}</Button>
          </div>
        </form>
      </main>
    </div>
  );
}

function SampleButton() {
  const { ws, today } = useWorkspace();
  return <Button variant="ghost" onClick={async () => {
    const [{ sampleWorkspace }, { LOCAL_KEY }] = await Promise.all([import("@/lib/sample"), import("@/lib/data/backend")]);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(sampleWorkspace(ws.profile, today)));
    // A full load is deliberate: it reads the new plan from storage.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/overview");
  }}>Try a sample plan</Button>;
}
