"use client";

import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "@/lib/zod";
import { backend, LOCAL_KEY } from "@/lib/data/backend";
import type { Op } from "@/lib/ops";
import { PROGRESS_LABEL } from "@/lib/progress";
import { TABLES, type ProgressType } from "@/lib/types";
import { hue } from "@/lib/theme";
import { useWorkspace } from "./app/workspace-provider";
import { PasswordForm } from "./auth-form";
import { useComposer } from "./forms/composer";
import { ThemePicker } from "./theme";
import { Panes, type Pane } from "./panes";
import { Button, ButtonLink, Confirm, Form, IconButton, PageHeader, SelectField, TextField } from "./ui";

const schema = z.object({
  display_name: z.string().trim().min(1, "Enter your name").max(80, "Keep this under 80 characters"),
  p1: z.string().trim().max(120), p2: z.string().trim().max(120), p3: z.string().trim().max(120),
  timezone: z.string(), week_starts_on: z.coerce.number(), default_progress_type: z.enum(["numeric", "percentage", "milestones", "checklist", "time", "habits"]),
});

export function SettingsView() {
  const { ws, commit, notify } = useWorkspace();
  const c = useComposer();
  const router = useRouter();
  const [reset, setReset] = useState(false);
  const p = ws.profile;
  const zones = useMemo(() => [...new Set([p.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort(), [p.timezone]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(ws, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "2027-plan.json" }).click();
    URL.revokeObjectURL(url);
  };
  const erase = () => {
    if (backend.mode === "local") {
      localStorage.removeItem(LOCAL_KEY);
      // A full load is deliberate: it drops the in-memory copy of the plan.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      return window.location.assign("/login");
    }
    const ops: Op[] = TABLES.flatMap((table) => ws[table].map((r): Op => ({ t: "delete", table, id: r.id })));
    commit([...ops, { t: "profile", patch: { priorities: [], map_settings: {}, onboarded_at: null } }]);
    router.replace("/onboarding");
  };

  const panes: Pane[] = [
    { id: "look", label: "Look", body: <div className="max-w-3xl"><ThemePicker /></div> },
    { id: "you", label: "You and your year", body: <div className="max-w-3xl">
        <Form schema={schema} className="@md:grid-cols-2" onValid={({ p1, p2, p3, ...v }) => commit([{ t: "profile", patch: { ...v, priorities: [p1, p2, p3].filter(Boolean) } }], { message: "Settings saved" })}>
          <TextField className="@md:col-span-2" label="Your name" name="display_name" defaultValue={p.display_name} />
          {[1, 2, 3].map((i) => <TextField key={i} className="@md:col-span-2" label={`Priority ${i}`} name={`p${i}`} defaultValue={p.priorities[i - 1] ?? ""} />)}
          <SelectField label="Timezone" name="timezone" defaultValue={p.timezone} options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} hint="Decides when your day starts and ends, wherever you open the app." />
          <SelectField label="Calendars start on" name="week_starts_on" defaultValue={p.week_starts_on} options={[{ value: "1", label: "Monday" }, { value: "0", label: "Sunday" }, { value: "6", label: "Saturday" }]} hint="Weekly habit targets always run Monday to Sunday." />
          <SelectField label="Measure new goals by" name="default_progress_type" defaultValue={p.default_progress_type} options={(Object.keys(PROGRESS_LABEL) as ProgressType[]).map((value) => ({ value, label: PROGRESS_LABEL[value] }))} />
          <div className="@md:col-span-2"><Button type="submit">Save settings</Button></div>
        </Form>
      </div> },
    { id: "categories", label: "Categories", body: <div className="max-w-3xl">
        {ws.categories.length > 0 && <ul className="panel mb-4 divide-y-2 divide-ink">{ws.categories.map((x) => (
          <li key={x.id} className="flex items-center gap-3 p-2 pl-3"><span className="size-6 border-2 border-ink" style={{ background: hue(x.color) }} aria-hidden /><span className="min-w-0 flex-1 truncate font-medium">{x.name}</span>
            <IconButton label={`Edit ${x.name}`} onClick={() => c.edit({ type: "category", id: x.id })}><Pencil className="size-4" /></IconButton><IconButton label={`Delete ${x.name}`} onClick={() => c.remove({ type: "category", id: x.id })}><Trash2 className="size-4" /></IconButton></li>
        ))}</ul>}
        <Button variant="outline" onClick={() => c.create("category")}><Plus className="size-4" />Category</Button>
      </div> },
    ...(backend.mode === "supabase" ? [{ id: "password", label: "Password", body: <div className="max-w-3xl"><PasswordForm onDone={() => notify("Password changed")} /></div> }] : []),
    { id: "setup", label: "Setup", body: <div className="max-w-3xl"><p className="mb-4">Go back through priorities, categories, first goals and habits. Nothing you&apos;ve added will be replaced.</p><ButtonLink variant="outline" href="/onboarding">Open setup</ButtonLink></div> },
    { id: "data", label: "Your data", body: <div className="max-w-3xl">
        <p className="mb-4">{backend.mode === "local" ? "Your plan is stored in this browser only. Download a copy before clearing browser data." : "Your plan is private to your account."}</p>
        <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={download}>Download my data</Button><Button variant="outline" className="text-danger-ink" onClick={() => setReset(true)}>Delete my plan</Button></div>
      </div> },
  ];

  return (
    <>
      <PageHeader art="settings" tone="accent" title="Settings" intro="Your colours, your year and your data." />
      <Panes always label="Settings" panes={panes} />
      {reset && <Confirm title="Delete your whole plan?" action="Delete my plan" onClose={() => setReset(false)} onConfirm={erase}
        body={`This permanently deletes all ${ws.goals.length} goals, ${ws.habits.length} habits, their history and your achievements. ${backend.mode === "supabase" ? "Your account stays open. " : ""}This can't be undone.`} />}
    </>
  );
}
