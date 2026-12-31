"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { deleteEntity, deletionImpact } from "@/lib/actions";
import { findEntity, TYPE_LABEL, type NodeRef, type ParentRef } from "@/lib/hierarchy";
import type { Goal, NodeType } from "@/lib/types";
import { useWorkspace } from "../app/workspace-provider";
import { Confirm, Modal } from "../ui";
import { CategoryForm, GoalForm, HabitForm, MilestoneForm, TaskForm } from "./entity-forms";
import { ProgressForm } from "./progress-form";

type Open =
  | { kind: "create"; type: NodeType; parent?: ParentRef }
  | { kind: "edit"; ref: NodeRef }
  | { kind: "delete"; ref: NodeRef; after?: () => void }
  | { kind: "progress"; goal?: Goal };
interface Composer {
  create: (type: NodeType, parent?: ParentRef) => void;
  edit: (ref: NodeRef) => void;
  remove: (ref: NodeRef, after?: () => void) => void;
  logProgress: (goal?: Goal) => void;
}
const Context = createContext<Composer | null>(null);
/** Every form in the app opens through here, so goals look and behave the same from any page. */
export function useComposer() {
  const c = useContext(Context);
  if (!c) throw new Error("useComposer must be used inside ComposerProvider");
  return c;
}
const FORM = { category: CategoryForm, goal: GoalForm, milestone: MilestoneForm, task: TaskForm, habit: HabitForm };

export function ComposerProvider({ children }: { children: ReactNode }) {
  const { ws, commit } = useWorkspace();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const api = useMemo<Composer>(() => ({
    create: (type, parent) => setOpen({ kind: "create", type, parent }),
    edit: (ref) => setOpen({ kind: "edit", ref }),
    remove: (ref, after) => setOpen({ kind: "delete", ref, after }),
    logProgress: (goal) => setOpen({ kind: "progress", goal }),
  }), []);

  let dialog: ReactNode = null;
  if (open?.kind === "create" || open?.kind === "edit") {
    const type = open.kind === "create" ? open.type : open.ref.type;
    const F = FORM[type];
    const exists = open.kind === "create" || findEntity(ws, open.ref);
    const name = TYPE_LABEL[type].toLowerCase();
    if (exists)
      dialog = (
        <Modal wide title={open.kind === "create" ? `New ${type === "milestone" ? "milestone or project" : name}` : `Edit ${name}`} onClose={close}>
          <F id={open.kind === "edit" ? open.ref.id : undefined} parent={open.kind === "create" ? open.parent : undefined} onDone={close} />
        </Modal>
      );
  } else if (open?.kind === "delete") {
    const name = TYPE_LABEL[open.ref.type].toLowerCase();
    dialog = (
      <Confirm title={`Delete this ${name}?`} body={deletionImpact(ws, open.ref)} action={`Delete ${name}`} onClose={close}
        onConfirm={() => { open.after?.(); commit(deleteEntity(open.ref), { message: `${TYPE_LABEL[open.ref.type]} deleted` }); }} />
    );
  } else if (open?.kind === "progress")
    dialog = <Modal title="Log progress" onClose={close}><ProgressForm goal={open.goal} onDone={close} /></Modal>;

  return <Context value={api}>{children}{dialog}</Context>;
}
