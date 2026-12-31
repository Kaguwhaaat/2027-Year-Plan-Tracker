"use client";

import "@xyflow/react/dist/style.css";
import { Background, ConnectionMode, ReactFlow, type Edge, type NodeChangeset } from "@xyflow/react";
import { useState } from "react";
import type { Progress } from "@/lib/progress";
import { edgeTypes, nodeTypes, type LineEdge, type MapNode } from "./map/nodes";
import { Button, CheckBox, ProgressReadout } from "./ui";

const item = (id: string, x: number, y: number, title: string, type: "category" | "goal" | "milestone" | "task" | "habit", label: string, color: string, meta = "", percent: number | null = null, done = false): MapNode => ({
  id, type: "item", position: { x, y }, data: { title, type, label, meta, color, percent, done, children: 0, collapsed: false, dim: false },
});
const NODES: MapNode[] = [
  { id: "year", type: "year", position: { x: 0, y: 40 }, data: { children: 0, collapsed: false } },
  item("health", 330, -70, "Health", "category", "Category", "#D52B26"),
  item("run", 630, -130, "Run a half marathon", "goal", "Goal", "#D52B26", "25%", 25),
  item("ten", 940, -190, "Run 10 km", "milestone", "Milestone", "#D52B26", "18 Mar", null, true),
  item("jog", 940, -70, "Morning run", "habit", "Habit", "#D52B26", "Mon, Wed, Sat"),
  item("make", 330, 170, "Creative work", "category", "Category", "#E9B83F"),
  item("zine", 630, 160, "Publish a photo zine", "goal", "Goal", "#E9B83F", "40%", 40),
  item("print", 940, 70, "Choose 40 photos", "task", "Task", "#E9B83F", "2 Apr", null, true),
  item("send", 940, 200, "Send to print", "milestone", "Milestone", "#E9B83F", "28 May"),
];
const EDGES = [["year", "health"], ["health", "run"], ["run", "ten"], ["run", "jog"], ["year", "make"], ["make", "zine"], ["zine", "print"], ["zine", "send"]].map(([a, b]): LineEdge => ({
  id: `${a}-${b}`, source: a, target: b, sourceHandle: "r", targetHandle: "l", type: "line", data: { color: ["health", "run", "ten", "jog"].includes(b) ? "#D52B26" : "#E9B83F", related: false, dim: false },
})) satisfies Edge[];

export function MapDemo() {
  const [nodes, setNodes] = useState(NODES);
  return (
    <div className="h-[26rem] border-4 border-ink bg-paper sm:h-[32rem]" role="group" aria-label="Example Year Map. Drag the nodes to rearrange it.">
      <ReactFlow<MapNode, LineEdge> nodes={nodes} edges={EDGES} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={(c: NodeChangeset<MapNode>) => setNodes((n) => c.applyTo(n))}
        fitView fitViewOptions={{ padding: "6%" }} minZoom={0.2} nodesConnectable={false} connectionMode={ConnectionMode.Loose} deleteKeyCode={null} zoomOnScroll={false} preventScrolling={false} forceColorMode="light" className="bg-paper!">
        <Background color="var(--line)" gap={28} size={2} />
      </ReactFlow>
    </div>
  );
}

export function GoalDemo() {
  const [books, setBooks] = useState(5);
  const [steps, setSteps] = useState([true, true, false, false]);
  const done = steps.filter(Boolean).length;
  const book: Progress = { type: "numeric", percent: Math.min(100, Math.floor((books / 12) * 100)), over: Math.max(0, books - 12), word: "complete", detail: `${books} of 12 books` };
  const zine: Progress = { type: "checklist", percent: done * 25, over: 0, word: "complete", detail: `${done} of 4 tasks` };
  return (
    <div className="grid gap-6">
      <div className="panel p-5"><h3 className="mb-4 text-xl font-bold">Read 12 books</h3><ProgressReadout p={book} title="Read 12 books" />
        <div className="mt-4 flex gap-2"><Button size="sm" onClick={() => setBooks(books + 1)}>Add a book</Button><Button size="sm" variant="outline" disabled={!books} onClick={() => setBooks(books - 1)}>Take one off</Button></div></div>
      <div className="panel p-5 sm:ml-12"><h3 className="mb-4 text-xl font-bold">Publish a photo zine</h3><ProgressReadout p={zine} title="Publish a photo zine" />
        <ul className="mt-4 grid gap-2">{["Choose 40 photos", "Write the introduction", "Design the layout", "Send to print"].map((t, i) => (
          <li key={t} className="flex items-center gap-3"><CheckBox label={t} checked={steps[i]} onChange={(v) => setSteps(steps.map((s, j) => (j === i ? v : s)))} />{t}</li>))}</ul></div>
    </div>
  );
}
