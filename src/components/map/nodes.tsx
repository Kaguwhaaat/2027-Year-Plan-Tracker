"use client";

import { BaseEdge, getSmoothStepPath, Handle, Position, useInternalNode, type Edge, type EdgeProps, type InternalNode, type Node, type NodeProps } from "@xyflow/react";
import { Check, Minus, Plus } from "lucide-react";
import { memo, useState } from "react";
import { NODE_W } from "@/lib/layout";
import type { NodeType } from "@/lib/types";
import { hue, inkOn } from "@/lib/theme";
import { cx } from "../ui";

export type ItemData = {
  title: string;
  type: NodeType;
  label: string;
  meta: string;
  color: string;
  done: boolean;
  percent: number | null;
  children: number;
  collapsed: boolean;
  dim: boolean;
  onToggle?: () => void;
};
export type ItemNode = Node<ItemData, "item">;
export type YearNode = Node<{ children: number; collapsed: boolean; onToggle?: () => void }, "year">;
export type MapNode = ItemNode | YearNode;

const handleClass = "size-3.5! rounded-none! border-2! border-ink! bg-field! hover:bg-accent!";
const Handles = ({ show }: { show: boolean }) => (
  <>
    <Handle id="l" type="source" position={Position.Left} isConnectable={show} className={cx(handleClass, !show && "opacity-0!")} aria-label="Drag to connect" />
    <Handle id="r" type="source" position={Position.Right} isConnectable={show} className={cx(handleClass, !show && "opacity-0!")} aria-label="Drag to connect" />
  </>
);
function Toggle({ count, collapsed, onToggle, title }: { count: number; collapsed: boolean; onToggle?: () => void; title: string }) {
  if (!count || !onToggle) return null;
  return (
    <button type="button" className="nodrag nopan data absolute -bottom-3.5 left-1/2 flex h-6 -translate-x-1/2 items-center gap-0.5 border-2 border-ink bg-field px-1.5 text-ink hover:bg-accent"
      aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} inside`} onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      {collapsed ? <Plus className="size-3.5" /> : <Minus className="size-3.5" />}{count}
    </button>
  );
}

export const ItemNodeView = memo(function ItemNodeView({ data: d, selected }: NodeProps<ItemNode>) {
  const solid = d.type === "category";
  return (
    <div style={{ width: NODE_W, ...(solid ? { background: hue(d.color), color: inkOn(d.color) } : {}) }}
      className={cx("node relative border-2 border-ink", !solid && "bg-panel", d.dim && "opacity-20", selected && "outline-4 outline-offset-2 outline-accent",
        d.type === "goal" && "border-3", (d.type === "task" || d.type === "habit") && "border-[1.5px]")}>
      <Handles show={Boolean(d.onToggle)} />
      {solid ? <p className="display px-3 py-3 text-xl break-words">{d.title}</p> : (
        <>
          <p className="data flex items-center justify-between gap-2 px-2.5 py-0.5 text-xs" style={{ background: hue(d.color), color: inkOn(d.color) }}><span>{d.label}</span><span className="truncate">{d.meta}</span></p>
          <p className={cx("flex items-start gap-1.5 px-2.5 py-2 leading-tight font-semibold break-words", d.type === "goal" ? "text-[1.0625rem]" : "text-sm")}>
            {d.done && <Check className="mt-px size-4 shrink-0 bg-accent" strokeWidth={3} aria-label="Complete" />}<span className="line-clamp-2 min-w-0">{d.title}</span>
          </p>
          {d.percent !== null && <div className="hatch h-2 border-t-[1.5px] border-ink bg-field" aria-hidden><div className="h-full bg-mark" style={{ width: `${d.percent}%` }} /></div>}
        </>
      )}
      <Toggle count={d.children} collapsed={d.collapsed} onToggle={d.onToggle} title={d.title} />
    </div>
  );
});

export const YearNodeView = memo(function YearNodeView({ data, selected }: NodeProps<YearNode>) {
  return (
    <div style={{ width: NODE_W + 10 }} className={cx("node relative border-4 border-ink bg-main px-3 py-2 text-center text-white", selected && "outline-4 outline-offset-2 outline-accent")}>
      <Handles show={Boolean(data.onToggle)} />
      <p className="display text-7xl">2027</p>
      <p className="text-sm font-semibold">The year under construction</p>
      <Toggle count={data.children} collapsed={data.collapsed} onToggle={data.onToggle} title="2027" />
    </div>
  );
});

/** Lines leave whichever side faces the other node, so they stay tidy wherever nodes are dragged. */
const box = (n: InternalNode) => ({ x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w: n.measured.width ?? NODE_W, h: n.measured.height ?? 60 });
/** Lines draw themselves when the map opens or a branch is opened, but not when moving around brings them into view. */
let drawUntil = Infinity;
export const drawLines = (ms: number) => { drawUntil = performance.now() + ms; };
const drawing = () => performance.now() < drawUntil;
export type LineEdge = Edge<{ color: string; related: boolean; dim: boolean }, "line">;
export function LineEdgeView({ id, source, target, data, selected, interactionWidth }: EdgeProps<LineEdge>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  const [draw] = useState(drawing);
  if (!s || !t) return null;
  const a = box(s), b = box(t);
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const stacked = Math.abs(dx) < (a.w + b.w) / 2 + 20;
  const down = b.y > a.y;
  const [path] = stacked
    ? getSmoothStepPath({ sourceX: a.x + a.w / 2, sourceY: down ? a.y + a.h : a.y, sourcePosition: down ? Position.Bottom : Position.Top, targetX: b.x + b.w / 2, targetY: down ? b.y : b.y + b.h, targetPosition: down ? Position.Top : Position.Bottom, borderRadius: 0 })
    : getSmoothStepPath({ sourceX: dx > 0 ? a.x + a.w : a.x, sourceY: a.y + a.h / 2, sourcePosition: dx > 0 ? Position.Right : Position.Left, targetX: dx > 0 ? b.x : b.x + b.w, targetY: b.y + b.h / 2, targetPosition: dx > 0 ? Position.Left : Position.Right, borderRadius: 0 });
  return <BaseEdge id={id} path={path} interactionWidth={interactionWidth ?? 24}
    className={draw ? (data?.related ? "cut" : "inked") : undefined} pathLength={draw && !data?.related ? 1 : undefined}
    style={{ stroke: selected ? "var(--ink)" : data && hue(data.color), strokeWidth: selected ? 5 : data?.related ? 2 : 3, strokeDasharray: data?.related ? "7 6" : undefined, opacity: data?.dim ? 0.15 : 1 }} />;
}
export const nodeTypes = { item: ItemNodeView, year: YearNodeView };
export const edgeTypes = { line: LineEdgeView };
