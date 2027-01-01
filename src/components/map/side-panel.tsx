"use client";

import { Link2Off, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { canLink, keyOf, TYPE_LABEL, titleOf, typeLabel, type NodeRef } from "@/lib/hierarchy";
import { linkRelated, setDone, setParent, updateGoal } from "@/lib/actions";
import { fmt } from "@/lib/dates";
import { goalProgress } from "@/lib/progress";
import type { Goal, Milestone, NodeType, Task } from "@/lib/types";
import { useWorkspace } from "../app/workspace-provider";
import { useComposer } from "../forms/composer";
import { CategoryForm, GoalForm, HabitForm, MilestoneForm, STATUS_LABEL, TaskForm } from "../forms/entity-forms";
import { Button, ButtonLink, CheckBox, IconButton, ProgressReadout, Switcher, Tag } from "../ui";
import { parentTitle, relatedGoal, type MapModel } from "./model";

const CHILDREN: Record<NodeType, { type: NodeType; label: string }[]> = {
  category: [{ type: "goal", label: "Goal" }],
  goal: [{ type: "goal", label: "Sub-goal" }, { type: "milestone", label: "Milestone or project" }, { type: "task", label: "Task" }, { type: "habit", label: "Habit" }],
  milestone: [{ type: "task", label: "Task" }, { type: "habit", label: "Habit" }],
  task: [], habit: [],
};
const FORM = { category: CategoryForm, goal: GoalForm, milestone: MilestoneForm, task: TaskForm, habit: HabitForm };

export function SidePanel({ model, selected, onSelect }: { model: MapModel; selected: string; onSelect: (key: string | null) => void }) {
  const { ws, today, commit } = useWorkspace();
  const c = useComposer();
  const [tab, setTab] = useState<"summary" | "edit">("summary");
  const node = model.byKey.get(selected);

  if (selected === "year")
    return (
      <Frame label="Centre of the map" title="2027" onClose={() => onSelect(null)}>
        <p>Everything grows from here. Add a branch here. On the Canvas you can also drag from a node&apos;s side handles to connect it.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(["category", "goal", "task", "habit"] as NodeType[]).map((t) => <Button key={t} size="sm" variant="outline" onClick={() => c.create(t, "year")}><Plus className="size-4" />{TYPE_LABEL[t]}</Button>)}
        </div>
      </Frame>
    );
  if (!node) return null;
  const { ref, entity } = node;
  const goal = relatedGoal(ws, node);
  const kids = model.kids.get(selected) ?? [];
  const related = ws.map_links.filter((l) => l.source_id === ref.id || l.target_id === ref.id);
  const F = FORM[ref.type];
  const date = ref.type === "task" ? (entity as Task).due_date : ref.type === "goal" || ref.type === "milestone" ? (entity as Milestone).target_date : null;
  const linkable = model.all.filter((n) => canLink(ws, ref, n.ref).ok);

  return (
    <Frame label={typeLabel(ref, entity)} title={titleOf(entity)} onClose={() => onSelect(null)}>
      <Switcher label="Panel view" value={tab} onChange={setTab} options={[{ value: "summary", label: "Summary" }, { value: "edit", label: "Edit" }]} />
      {tab === "edit" ? <div className="mt-5"><F key={selected} id={ref.id} onDone={() => setTab("summary")} /></div> : (
        <div className="mt-5 grid gap-5">
          {entity.description && <p className="whitespace-pre-wrap">{entity.description}</p>}
          {ref.type === "goal" && <ProgressReadout p={goalProgress(ws, entity as Goal, today)} title={titleOf(entity)} />}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-muted">Under</dt><dd>{node.parent && node.parent !== "year" ? <button className="text-left font-medium underline underline-offset-2" onClick={() => onSelect(node.parent)}>{parentTitle(model, node.parent)}</button> : parentTitle(model, node.parent)}</dd>
            {ref.type === "goal" && <><dt className="text-muted">Status</dt><dd><label><span className="sr-only">Status</span>
              <select className="border-2 border-ink bg-field px-2 py-1" value={(entity as Goal).status} onChange={(e) => commit(updateGoal(ws, ref.id, { status: e.target.value as Goal["status"] }, today))}>
                {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></dd></>}
            {"priority" in entity && <><dt className="text-muted">Priority</dt><dd className="capitalize">{entity.priority}</dd></>}
            {date && <><dt className="text-muted">{ref.type === "task" ? "Due" : "Target"}</dt><dd>{fmt(date)}</dd></>}
          </dl>
          {(ref.type === "task" || ref.type === "milestone") && (
            <div className="flex items-center gap-3 font-medium"><CheckBox label="Complete" checked={Boolean((entity as Task).completed_on)} onChange={(v) => commit(setDone(ws, ref.type as "task", ref.id, v, today))} />Complete</div>
          )}
          {goal && <ButtonLink href={`/goals/${goal.id}`} variant="ink">{ref.type === "goal" ? "Open goal" : `Open ${goal.title}`}</ButtonLink>}
          {ref.type === "habit" && <ButtonLink href="/tracker" variant="outline">Open in Daily Tracker</ButtonLink>}

          {CHILDREN[ref.type].length > 0 && (
            <div>
              <h3 className="mb-2 font-bold">Inside this {TYPE_LABEL[ref.type].toLowerCase()}</h3>
              {kids.length > 0 && <ul className="panel mb-3 divide-y divide-line">
                {kids.map((k) => <li key={k.key}><button className="flex min-h-10 w-full items-center gap-2 px-3 text-left hover:bg-shade" onClick={() => onSelect(k.key)}><Tag>{typeLabel(k.ref, k.entity)}</Tag><span className="truncate">{titleOf(k.entity)}</span></button></li>)}
              </ul>}
              <div className="flex flex-wrap gap-2">{CHILDREN[ref.type].map((x) => <Button key={x.label} size="sm" variant="outline" onClick={() => c.create(x.type, ref)}><Plus className="size-4" />{x.label}</Button>)}</div>
            </div>
          )}
          <div>
            <h3 className="mb-2 font-bold">Related items</h3>
            {related.length > 0 && <ul className="panel mb-3 divide-y divide-line">
              {related.map((l) => {
                const o: NodeRef = l.source_id === ref.id ? { type: l.target_type, id: l.target_id } : { type: l.source_type, id: l.source_id };
                const n = model.byKey.get(keyOf(o));
                return n && <li key={l.id} className="flex items-center"><button className="min-h-10 min-w-0 flex-1 truncate px-3 text-left hover:bg-shade" onClick={() => onSelect(n.key)}>{titleOf(n.entity)}</button>
                  <IconButton label={`Remove link to ${titleOf(n.entity)}`} onClick={() => commit([{ t: "delete", table: "map_links", id: l.id }], { message: "Link removed" })}><X className="size-4" /></IconButton></li>;
              })}
            </ul>}
            {linkable.length > 0 && <label className="text-sm"><span className="sr-only">Link a related item</span>
              <select className="input" value="" onChange={(e) => { const n = model.byKey.get(e.target.value); if (n) commit(linkRelated(ref, n.ref), { message: "Linked as related" }); }}>
                <option value="">Link a related item</option>{linkable.map((n) => <option key={n.key} value={n.key}>{typeLabel(n.ref, n.entity)}: {titleOf(n.entity)}</option>)}
              </select></label>}
          </div>
          <div className="flex flex-wrap gap-2 border-t-2 border-ink pt-4">
            {node.parent && <Button size="sm" variant="outline" onClick={() => commit(setParent(ref, null), { message: `Disconnected from ${parentTitle(model, node.parent)}`, undo: true })}><Link2Off className="size-4" />Disconnect</Button>}
            <Button size="sm" variant="outline" onClick={() => c.remove(ref, () => onSelect(null))}><Trash2 className="size-4" />Delete</Button>
          </div>
        </div>
      )}
    </Frame>
  );
}
function Frame({ label, title, onClose, children }: { label: string; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <aside aria-label={`${label} details`} className="rise absolute inset-x-0 bottom-0 z-20 max-h-[70%] overflow-y-auto border-t-4 border-ink bg-paper sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-96 sm:border-t-0 sm:border-l-4">
      <div className="sticky top-0 z-10 flex items-start gap-3 border-b-2 border-ink bg-accent p-4">
        <div className="min-w-0 flex-1"><p className="data">{label}</p><h2 className="text-xl leading-tight font-bold break-words">{title}</h2></div>
        <IconButton label="Close details" onClick={onClose}><X /></IconButton>
      </div>
      <div className="p-4">{children}</div>
    </aside>
  );
}
