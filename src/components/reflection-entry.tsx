"use client";

import Link from "next/link";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { uid } from "@/lib/actions";
import { fmt, maxDate } from "@/lib/dates";
import { PROMPTS } from "@/lib/reflections";
import type { Note } from "@/lib/types";
import { reflectionSchema } from "@/lib/validation";
import { useWorkspace } from "./app/workspace-provider";
import { AreaField, Button, Confirm, cx, Form, IconButton, Modal, SelectField, TextField } from "./ui";

/** Writes a new entry, or edits one when `note` is given. Changing the question keeps the text. */
export function ReflectionForm({ note, goalId = null, onDone }: { note?: Note; goalId?: string | null; onDone: () => void }) {
  const { ws, today, commit } = useWorkspace();
  const [prompt, setPrompt] = useState(note?.prompt ?? "");
  const latest = maxDate(today, note?.note_date ?? today);
  // An entry can hold a question that is no longer on the list. Editing it must not lose that question.
  const questions = note?.prompt && !PROMPTS.includes(note.prompt) ? [...PROMPTS, note.prompt] : PROMPTS;
  return (
    <Form schema={reflectionSchema(latest)} onValid={(v) => {
      commit([note ? { t: "patch", table: "notes", id: note.id, patch: v } : { t: "insert", table: "notes", row: { id: uid(), ...v, created_at: new Date().toISOString() } }],
        { message: note ? "Reflection updated" : "Reflection saved", undo: Boolean(note) });
      onDone();
    }}>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Start from a question, or don&apos;t</legend>
        <div className="grid border-2 border-ink bg-panel">
          {["", ...questions].map((q, i) => (
            <label key={q} className={cx("flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 font-medium has-focus-visible:outline-3 has-focus-visible:-outline-offset-4 has-focus-visible:outline-mark", i > 0 && "border-t border-ink", prompt === q ? "bg-accent" : "hover:bg-shade")}>
              <input type="radio" name="prompt" value={q} checked={prompt === q} onChange={() => setPrompt(q)} className="sr-only" />
              <span aria-hidden className="grid size-5 shrink-0 place-items-center border-2 border-ink bg-field text-xs leading-none font-bold">{prompt === q && "✓"}</span>
              {q || "Blank note"}
            </label>
          ))}
        </div>
      </fieldset>
      <AreaField label={prompt || "Your note"} name="body" rows={7} defaultValue={note?.body} />
      <div className="grid gap-4 @md:grid-cols-2">
        <TextField label="Date" name="note_date" type="date" max={latest} defaultValue={note?.note_date ?? today} />
        <SelectField label="Goal (optional)" name="goal_id" defaultValue={note ? note.goal_id ?? "" : goalId ?? ""} options={[{ value: "", label: "No goal" }, ...ws.goals.map((g) => ({ value: g.id, label: g.title }))]} />
      </div>
      <Button type="submit" className="justify-self-start">{note ? "Save changes" : "Save reflection"}</Button>
    </Form>
  );
}

export function ReflectionEntry({ note, showGoal }: { note: Note; showGoal?: boolean }) {
  const { ws, commit } = useWorkspace();
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const goal = showGoal ? ws.goals.find((g) => g.id === note.goal_id) : undefined;
  const day = fmt(note.note_date, "EEE d MMM yyyy");
  return (
    <li className="panel flex gap-3 p-4 sm:p-5">
      <article className="min-w-0 flex-1">
        <p className="data text-muted">{day}</p>
        {note.prompt && <h4 className="mt-1 text-lg leading-snug font-bold">{note.prompt}</h4>}
        <p className="mt-1 max-w-prose break-words whitespace-pre-wrap">{note.body}</p>
        {goal && <p className="mt-3 border-l-4 border-accent pl-3"><Link href={`/goals/${goal.id}`} className="font-semibold break-words underline underline-offset-4">{goal.title}</Link></p>}
      </article>
      <div className="flex shrink-0 flex-col sm:flex-row sm:self-start">
        <IconButton label={`Edit entry from ${day}`} onClick={() => setOpen("edit")}><Pencil className="size-4" /></IconButton>
        <IconButton label={`Delete entry from ${day}`} onClick={() => setOpen("delete")}><Trash2 className="size-4" /></IconButton>
      </div>
      {open === "edit" && <Modal wide title="Edit reflection" onClose={() => setOpen(null)}><ReflectionForm note={note} onDone={() => setOpen(null)} /></Modal>}
      {open === "delete" && <Confirm title="Delete this entry?" body={`Your entry from ${day} will be permanently deleted. This can't be undone.`} action="Delete entry" onClose={() => setOpen(null)}
        onConfirm={() => commit([{ t: "delete", table: "notes", id: note.id }], { message: "Entry deleted" })} />}
    </li>
  );
}
