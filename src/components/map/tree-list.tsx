"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import type { TreeNode } from "@/lib/hierarchy";
import { hue } from "@/lib/theme";
import { cx, Empty, Tag } from "../ui";
import type { MapModel } from "./model";

/** The same plan as the canvas, as an outline that works well with a keyboard or screen reader. */
export function TreeList({ model, selected, onSelect, onToggle }: { model: MapModel; selected: string | null; onSelect: (key: string) => void; onToggle: (n: TreeNode) => void }) {
  const shown = new Set(model.visible.map((n) => n.key));
  // While filtering, keep the ancestors of every match so the path to it stays readable.
  const keep = new Set<string>();
  if (model.filtering) for (const n of model.visible) if (model.matches(n)) for (let k: string | null = n.key; k && k !== "year" && !keep.has(k); k = model.byKey.get(k)?.parent ?? null) keep.add(k);
  const ok = (n: TreeNode) => shown.has(n.key) && (!model.filtering || keep.has(n.key));

  const branch = (list: TreeNode[], depth: number) => (
    <ul className={cx(depth > 0 && "ml-4 border-l-2 border-ink pl-3 sm:ml-6 sm:pl-5")}>
      {list.filter(ok).map((n) => {
        const d = model.describe(n);
        const kids = (model.kids.get(n.key) ?? []).filter((k) => !model.archived.has(k.key));
        const open = kids.some((k) => shown.has(k.key));
        return (
          <li key={n.key} className="py-1">
            <div className={cx("flex items-stretch border-2 border-ink", selected === n.key ? "bg-accent" : "bg-panel", model.filtering && !model.matches(n) && "opacity-60")}>
              <span className="w-3 shrink-0" style={{ background: hue(model.color(n)) }} aria-hidden />
              {kids.length > 0 ? (
                <button className="grid w-10 shrink-0 place-items-center hover:bg-shade" aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${d.title}`} onClick={() => onToggle(n)}>
                  {open ? <ChevronDown className="size-5" /> : <ChevronRight className="size-5" />}
                </button>
              ) : <span className="w-3 shrink-0" />}
              <button className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5 text-left" onClick={() => onSelect(n.key)}>
                <span className={cx("min-w-0 break-words", n.ref.type === "category" ? "display text-xl" : n.ref.type === "goal" ? "font-bold" : "", d.done && "line-through")}>{d.title}</span>
                {n.ref.type !== "category" && <Tag>{d.label}</Tag>}<span className="data ml-auto text-muted">{d.meta}</span>
              </button>
            </div>
            {open && branch(kids, depth + 1)}
          </li>
        );
      })}
    </ul>
  );
  const roots = model.all.filter((n) => n.parent === "year");
  const loose = model.all.filter((n) => !n.parent);
  if (!roots.some(ok) && !loose.some(ok))
    return <Empty title={model.filtering ? "Nothing matches" : "No branches yet"}>{model.filtering ? "Try a different search or clear the filters." : "Add a category to start your year, then hang goals from it."}</Empty>;
  return (
    <>
      {branch(roots, 0)}
      {loose.some(ok) && <><h2 className="display mt-8 mb-2 text-2xl">Not connected</h2>{branch(loose, 0)}</>}
    </>
  );
}
