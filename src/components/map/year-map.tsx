"use client";

import "@xyflow/react/dist/style.css";
import {
  Background, ConnectionMode, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type NodeChangeset, type Viewport,
} from "@xyflow/react";
import { Grid3x3, Maximize, Plus, Search, WandSparkles, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { linkRelated, setParent } from "@/lib/actions";
import { canLink, canParent, refOf, TABLE_OF, titleOf, type NodeRef, type TreeNode } from "@/lib/hierarchy";
import { resolvePositions, type XY } from "@/lib/layout";
import { chooseView, mapView, PHONE } from "@/lib/map-view";
import type { Op } from "@/lib/ops";
import type { MapSettings } from "@/lib/types";
import { hue } from "@/lib/theme";
import { useWorkspace } from "../app/workspace-provider";
import { useComposer } from "../forms/composer";
import { Button, cx, IconButton, Modal, Switcher } from "../ui";
import { buildModel, parentTitle, type Filters, type MapModel } from "./model";
import { drawLines, edgeTypes, nodeTypes, type LineEdge, type MapNode } from "./nodes";
import { SidePanel } from "./side-panel";
import { SolidMap, type Solids } from "./solid";
import { TreeList } from "./tree-list";

const watchPhone = (changed: () => void) => {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", changed);
  return () => q.removeEventListener("change", changed);
};
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);

export function YearMap() {
  return <ReactFlowProvider><Workspace /></ReactFlowProvider>;
}

function Workspace() {
  const { ws, today, commit } = useWorkspace();
  const c = useComposer();
  const flow = useReactFlow();
  const settings = ws.profile.map_settings;
  const [filters, setFilters] = useState<Filters>({ query: "", category: "", status: "open" });
  const [selected, setSelected] = useState<string | null>(null);
  const [pair, setPair] = useState<[string, string] | null>(null);
  const model = useMemo(() => buildModel(ws, today, filters), [ws, today, filters]);
  const phone = usePhone();
  const view = mapView(settings, phone);
  const solids = useRef<Solids>(null);

  const wsRef = useRef(ws);
  useEffect(() => { wsRef.current = ws; }, [ws]);
  const saveSettings = useCallback((p: Partial<MapSettings>) => commit([{ t: "profile", patch: { map_settings: { ...wsRef.current.profile.map_settings, ...p } } }]), [commit]);
  const toggle = useCallback((n: TreeNode) => commit([{ t: "patch", table: TABLE_OF[n.ref.type], id: n.ref.id, patch: { map_collapsed: !n.entity.map_collapsed } }]), [commit]);

  const tidy = () => {
    const ops: Op[] = model.all.map((n) => ({ t: "patch", table: TABLE_OF[n.ref.type], id: n.ref.id, patch: { map_x: null, map_y: null } }));
    commit(ops, { message: "Layout tidied", undo: true });
    saveSettings({ year: undefined });
    setTimeout(() => flow.fitView({ padding: "8%", duration: 300 }), 60);
  };
  const search = () => {
    const hits = model.visible.filter(model.matches);
    if (view === "3d") solids.current?.show(hits.map((n) => n.key));
    if (view === "canvas" && hits.length) void flow.fitView({ nodes: hits.map((n) => ({ id: n.key })), padding: "20%", maxZoom: 1.1, duration: 300 });
  };

  return (
    <div className="flex h-[calc(100dvh-7rem)] flex-col lg:h-dvh">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b-4 border-ink bg-paper px-4 py-3">
        <h1 className="display cut -mt-3 mr-auto -ml-4 bg-main px-4 py-3 2xl:-mb-3 text-3xl text-white sm:text-4xl 2xl:mr-0">The Year Map</h1>
        <Switcher label="Map view" value={view} onChange={(v) => saveSettings(chooseView(v, phone))} options={[{ value: "canvas", label: "Canvas" }, { value: "3d", label: "3D" }, { value: "list", label: "List" }]} />
        <form className="flex min-w-0 flex-1 flex-wrap gap-2 max-2xl:order-last max-2xl:basis-full" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <label className="relative min-w-32 flex-1"><span className="sr-only">Search the map</span><Search className="absolute top-3 left-3 size-5 text-muted" aria-hidden />
            <input type="search" className="input pl-10!" placeholder="Search" value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} /></label>
          <label><span className="sr-only">Category</span><select className="input max-w-44" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
            <option value="">All categories</option>{ws.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label><span className="sr-only">Status</span><select className="input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters["status"] })}>
            <option value="open">Current</option><option value="done">Completed</option><option value="all">Include archived</option></select></label>
        </form>
        <Button onClick={() => c.create("category", "year")}><Plus className="size-5" />Category</Button>
        <Button variant="outline" onClick={() => c.create("goal", "year")}><Plus className="size-5" />Goal</Button>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {view === "canvas" ? <Canvas model={model} selected={selected} onSelect={setSelected} onConnect={(a, b) => setPair([a, b])} saveSettings={saveSettings} toggle={toggle} tidy={tidy} /> : view === "3d" ? <SolidMap key={String(phone)} ref={solids} phone={phone} model={model} selected={selected} onSelect={setSelected} saveSettings={saveSettings} toggle={toggle} /> : (
          <div className="blueprint h-full overflow-y-auto p-4 sm:p-8"><div className={cx("max-w-4xl", selected && "sm:mr-96")}>
            {settings.yearCollapsed && <Button className="mb-4" variant="outline" onClick={() => saveSettings({ yearCollapsed: false })}>Show all branches</Button>}
            <TreeList model={model} selected={selected} onSelect={setSelected} onToggle={toggle} />
          </div></div>
        )}
        {selected && <SidePanel key={selected} model={model} selected={selected} onSelect={setSelected} />}
      </div>
      {pair && <ConnectDialog model={model} pair={pair} onClose={() => setPair(null)} />}
    </div>
  );
}

function Canvas({ model, selected, onSelect, onConnect, saveSettings, toggle, tidy }: {
  model: MapModel; selected: string | null; onSelect: (k: string | null) => void; onConnect: (a: string, b: string) => void;
  saveSettings: (p: Partial<MapSettings>) => void; toggle: (n: TreeNode) => void; tidy: () => void;
}) {
  const { ws, commit } = useWorkspace();
  const c = useComposer();
  const flow = useReactFlow();
  const s = ws.profile.map_settings;
  const [edge, setEdge] = useState<string | null>(null);
  useEffect(() => { drawLines(1500); return () => drawLines(Infinity); }, []);
  const [start] = useState(s.viewport); // only read once; React Flow owns the viewport afterwards

  const positions = useMemo(() => resolvePositions(model.all, s.year), [model.all, s.year]);
  const derived = useMemo<MapNode[]>(() => {
    const count = (k: string) => (model.kids.get(k) ?? []).filter((n) => !model.archived.has(n.key)).length;
    return [
      { id: "year", type: "year", position: positions.get("year")!, ariaLabel: "2027, the centre of the map", data: { children: count("year"), collapsed: Boolean(s.yearCollapsed), onToggle: () => { drawLines(600); saveSettings({ yearCollapsed: !s.yearCollapsed }); } } },
      ...model.visible.map((n): MapNode => {
        const d = model.describe(n);
        return {
          id: n.key, type: "item", position: positions.get(n.key)!, ariaLabel: `${d.label}: ${d.title}`,
          data: { ...d, type: n.ref.type, color: model.color(n), children: count(n.key), collapsed: n.entity.map_collapsed, dim: !model.matches(n), onToggle: () => { drawLines(600); toggle(n); } },
        };
      }),
    ];
  }, [model, positions, s.yearCollapsed, saveSettings, toggle]);

  // React Flow owns positions while something is being dragged; the saved plan owns everything else.
  const [nodes, setNodes] = useState<MapNode[]>(derived);
  const [lastDerived, setLastDerived] = useState(derived);
  if (derived !== lastDerived) {
    setLastDerived(derived);
    const prev = new Map(nodes.map((n) => [n.id, n]));
    setNodes(derived.map((n) => ({ ...prev.get(n.id), ...n }) as MapNode));
  }
  const shown = useMemo(() => nodes.map((n) => ({ ...n, selected: n.id === selected })), [nodes, selected]);

  const edges = useMemo<LineEdge[]>(() => {
    const vis = new Set(derived.map((n) => n.id));
    const ends = { sourceHandle: "r", targetHandle: "l", type: "line" as const };
    return [
      ...model.visible.filter((n) => n.parent && vis.has(n.parent)).map((n): LineEdge => ({ id: `tree|${n.key}`, source: n.parent!, target: n.key, ...ends, selected: edge === `tree|${n.key}`, data: { color: model.color(n), related: false, dim: !model.matches(n) } })),
      ...ws.map_links.map((l): LineEdge => ({ id: `link|${l.id}`, source: `${l.source_type}:${l.source_id}`, target: `${l.target_type}:${l.target_id}`, ...ends, selected: edge === `link|${l.id}`, data: { color: "#171717", related: true, dim: model.filtering } }))
        .filter((e) => vis.has(e.source) && vis.has(e.target)),
    ];
  }, [derived, model, ws.map_links, edge]);

  /* Saving positions. Only coordinates are written here, never parents. */
  const moved = useRef(new Map<string, XY>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef({ model, positions });
  useEffect(() => { live.current = { model, positions }; }, [model, positions]);
  const savePositions = useCallback(() => {
    clearTimeout(timer.current);
    if (!moved.current.size) return;
    const round = (p: XY) => ({ map_x: Math.round(p.x), map_y: Math.round(p.y) });
    const ops: Op[] = [];
    for (const n of live.current.model.all) {
      // Pin nodes that were never placed by hand, so moving a parent doesn't drag them along.
      const at = moved.current.get(n.key) ?? (n.entity.map_x === null ? live.current.positions.get(n.key) : undefined);
      if (at) ops.push({ t: "patch", table: TABLE_OF[n.ref.type], id: n.ref.id, patch: round(at) });
    }
    const year = moved.current.get("year");
    moved.current.clear();
    commit(ops);
    if (year) saveSettings({ year });
  }, [commit, saveSettings]);
  useEffect(() => savePositions, [savePositions]);

  const onNodesChange = useCallback((changes: NodeChangeset<MapNode>) => {
    setNodes((ns) => changes.applyTo(ns));
    for (const x of changes) if (x.type === "position" && x.position && !x.dragging) moved.current.set(x.id, x.position);
    if (moved.current.size) {
      clearTimeout(timer.current);
      timer.current = setTimeout(savePositions, 350);
    }
  }, [savePositions]);

  const vpTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onMoveEnd = useCallback((_: unknown, viewport: Viewport) => {
    clearTimeout(vpTimer.current);
    vpTimer.current = setTimeout(() => saveSettings({ viewport }), 700);
  }, [saveSettings]);
  useEffect(() => () => clearTimeout(vpTimer.current), []);

  const disconnect = (id: string) => {
    const [kind, key] = id.split("|");
    setEdge(null);
    if (kind === "link") return commit([{ t: "delete", table: "map_links", id: key }], { message: "Link removed" });
    const n = model.byKey.get(key);
    if (n) commit(setParent(n.ref, null), { message: `${titleOf(n.entity)} disconnected`, undo: true });
  };
  const edgeText = (() => {
    const e = edges.find((x) => x.id === edge);
    return e && `${parentTitle(model, e.source)} to ${parentTitle(model, e.target)}`;
  })();

  return (
    <div className="h-full" onKeyDown={(e) => {
      if ((e.key !== "Delete" && e.key !== "Backspace") || (e.target as HTMLElement).closest("input,textarea,select")) return;
      if (edge) disconnect(edge);
      else if (selected && selected !== "year") c.remove(refOf(selected) as NodeRef, () => onSelect(null));
    }}>
      <ReactFlow<MapNode, LineEdge>
        nodes={shown} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange} onMoveEnd={onMoveEnd}
        onNodeClick={(_, n) => { onSelect(n.id); setEdge(null); }} onEdgeClick={(_, e) => { setEdge(e.id); onSelect(null); }}
        onPaneClick={() => { onSelect(null); setEdge(null); }}
        onConnect={(x: Connection) => x.source !== x.target && onConnect(x.source, x.target)}
        isValidConnection={(x) => x.source !== x.target}
        connectionMode={ConnectionMode.Loose} connectionLineStyle={{ stroke: "var(--ink)", strokeWidth: 3 }} connectionRadius={36}
        deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
        minZoom={0.1} maxZoom={2} onlyRenderVisibleElements
        defaultViewport={start ?? { x: 0, y: 0, zoom: 0.8 }} fitView={!start} fitViewOptions={{ padding: "8%", maxZoom: 1 }}
        forceColorMode="light" className="bg-paper!"
      >
        {s.showGrid !== false && <Background color="var(--line)" gap={28} size={2} />}
        <MiniMap pannable zoomable position="bottom-left" className="hidden! border-2! border-ink! bg-panel! md:block!" nodeColor={(n) => (n.id === "year" ? "var(--main)" : hue((n.data as { color?: string }).color ?? "#171717"))} maskColor="color-mix(in srgb, var(--ink) 14%, transparent)" ariaLabel="Map overview" />
      </ReactFlow>
      <div className="absolute top-3 left-3 z-10 grid border-2 border-ink bg-panel" role="toolbar" aria-label="Map controls">
        <IconButton label="Zoom in" onClick={() => flow.zoomIn({ duration: 150 })}><ZoomIn className="size-5" /></IconButton>
        <IconButton label="Zoom out" onClick={() => flow.zoomOut({ duration: 150 })}><ZoomOut className="size-5" /></IconButton>
        <IconButton label="Fit to screen" onClick={() => flow.fitView({ padding: "8%", duration: 300 })}><Maximize className="size-5" /></IconButton>
        <IconButton label="Tidy layout" onClick={tidy}><WandSparkles className="size-5" /></IconButton>
        <IconButton label={s.showGrid === false ? "Show grid" : "Hide grid"} aria-pressed={s.showGrid !== false} onClick={() => saveSettings({ showGrid: s.showGrid === false })}><Grid3x3 className="size-5" /></IconButton>
      </div>
      {!model.all.length && (
        <div className="panel absolute bottom-6 left-1/2 z-10 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 p-5">
          <h2 className="display text-2xl">Add your first branch</h2>
          <p className="mt-1">Start with a part of life you want to work on, then hang goals from it.</p>
          <Button className="mt-4" onClick={() => c.create("category", "year")}>Add category</Button>
        </div>
      )}
      {edge && edgeText && (
        <div className="panel rise absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 p-2 pl-4">
          <span className="truncate">{edgeText}</span><Button size="sm" onClick={() => disconnect(edge)}>Disconnect</Button>
        </div>
      )}
    </div>
  );
}

/** Drawing a line never changes the plan by itself. This asks what the line should mean. */
function ConnectDialog({ model, pair: [a, b], onClose }: { model: MapModel; pair: [string, string]; onClose: () => void }) {
  const { ws, commit } = useWorkspace();
  const A = refOf(a), B = refOf(b);
  const name = (k: string) => parentTitle(model, k);
  const options: { text: string; hint: string; ops: Op[]; done: string }[] = [];
  const reasons: string[] = [];
  const tryParent = (childKey: string, parentKey: string) => {
    const child = refOf(childKey), parent = refOf(parentKey);
    if (child === "year") return;
    const v = canParent(ws, child, parent);
    if (!v.ok) return void reasons.push(v.reason);
    const now = model.byKey.get(childKey)?.parent ?? null;
    options.push({ text: `Put "${name(childKey)}" under "${name(parentKey)}"`, hint: now ? `Moves it from ${name(now)}.` : "Connects it to your plan.", ops: setParent(child, parent), done: `${name(childKey)} is now under ${name(parentKey)}` });
  };
  tryParent(b, a);
  tryParent(a, b);
  if (A !== "year" && B !== "year") {
    const v = canLink(ws, A, B);
    if (v.ok) options.push({ text: "Link as related", hint: "Draws a dashed line. The structure stays the same.", ops: linkRelated(A, B), done: "Linked as related" });
    else reasons.push(v.reason);
  }
  return (
    <Modal title="Connect these" onClose={onClose}>
      {options.length ? (
        <ul className="grid gap-3">{options.map((o) => (
          <li key={o.text}><button className="panel w-full p-4 text-left hover:bg-accent" onClick={() => { commit(o.ops, { message: o.done, undo: o.ops[0].t === "patch" }); onClose(); }}>
            <strong className="block">{o.text}</strong>{o.hint}</button></li>
        ))}</ul>
      ) : <p>{[...new Set(reasons)].join(" ")}</p>}
    </Modal>
  );
}
