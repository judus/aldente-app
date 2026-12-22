import {
  createContext,
  useContext,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type MouseEvent,
} from "react";
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  SelectionMode,
  useNodeConnections,
  useUpdateNodeInternals,
  useStore,
  useStoreApi,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type NodeProps,
  type Viewport,
} from "@xyflow/react";
import type { Point, Endpoint, Cable } from "./compositions.js";
export type { Viewport };
export type Port = { id: string; label: string; color: string; at?: Point };
export type Card = {
  id: string;
  position: Point;
  title: string;
  headerAction?: ReactNode;
  inputs: Port[];
  outputs: Port[];
  width: number;
  tint?: string;
  body: ReactNode;
  portsBelow?: boolean;
  custom?: { height: number; drag: Point & { width: number; height: number } };
};
export type EditorAPI = {
  fit: () => void;
  zoom: (factor: number) => void;
  toGraph: (screen: Point) => Point;
};
/** A drag released on an empty area. Only the consumer may create or wire a node. */
export type CableDrop = {
  origin: Endpoint;
  direction: "input" | "output";
  screen: Point;
  position: Point;
};
export type EditorProps = {
  cards: Card[];
  cables: Cable[];
  selection: string[];
  onSelect: (ids: string[]) => void;
  onMove: (changes: Map<string, Point>) => void;
  onConnect: (c: Cable) => void;
  onDisconnect: (input: Endpoint) => void;
  hint?: (c: Cable) => boolean;
  onOpen?: (id: string) => void;
  onMenu?: (screen: Point, node?: string) => void;
  onAdd?: (position: Point, screen: Point) => void;
  onCableDrop?: (drop: CableDrop) => void;
  initialView?: Viewport | undefined;
  onView?: (view: Viewport) => void;
  api?: (api: EditorAPI) => void;
  cull?: boolean;
};
type FlowNode = Node<{ card: Card }, "card">;
const Host = createContext<EditorProps | null>(null);
function useHost() {
  const p = useContext(Host);
  if (!p) throw Error("Missing editor");
  return p;
}
function Socket({
  node,
  port,
  input,
}: {
  node: string;
  port: Port;
  input: boolean;
}) {
  const host = useHost();
  const start = useStore(
    (s) => s.connection.fromHandle ?? s.connectionClickStartHandle,
  );
  const handleType = input ? "target" : "source";
  const connections = useNodeConnections({ handleType, handleId: port.id });
  const end = { node, port: port.id };
  const other = start?.id ? { node: start.nodeId, port: start.id } : null;
  const candidate = input ? start?.type === "source" : start?.type === "target";
  const possible =
    !other ||
    (candidate &&
      (host.hint?.(
        input ? { from: other, to: end } : { from: end, to: other },
      ) ??
        true)) ||
    (start?.type === (input ? "target" : "source") &&
      other.node === node &&
      other.port === port.id);
  const style: CSSProperties = {
    color: port.color,
    opacity: possible ? 1 : 0.28,
    ...(port.at
      ? {
          position: "absolute",
          left: port.at.x,
          top: port.at.y,
          width: 0,
          height: 0,
        }
      : {}),
  };
  return (
    <div
      className={
        "wg-port " + (input ? "in" : "out") + (port.at ? " exact" : "")
      }
      style={style}
      title={port.label}
      onContextMenu={(e) => {
        if (input) {
          e.preventDefault();
          e.stopPropagation();
          host.onDisconnect(end);
        }
      }}
    >
      {!port.at && port.label}
      <Handle
        id={port.id}
        type={handleType}
        data-connected={connections.length > 0}
        position={input ? Position.Left : Position.Right}
        aria-label={port.label}
      />
    </div>
  );
}
function Face({ data, selected }: NodeProps<FlowNode>) {
  const { card: c } = data;
  const host = useHost();
  const update = useUpdateNodeInternals();
  const layout = JSON.stringify([
    c.inputs,
    c.outputs,
    c.portsBelow,
    c.custom,
    c.width,
  ]);
  const lastLayout = useRef(layout);
  useLayoutEffect(() => {
    if (lastLayout.current === layout) return;
    lastLayout.current = layout;
    update(c.id);
  }, [c.id, layout, update]);
  const ports = (
    <div className="wg-ports">
      {[c.inputs, c.outputs].map((list, i) => (
        <div key={i}>
          {list.map((p) => (
            <Socket key={p.id} node={c.id} port={p} input={!i} />
          ))}
        </div>
      ))}
    </div>
  );
  const drag = c.custom?.drag;
  return (
    <section
      className={
        "wg-card" + (selected ? " chosen" : "") + (drag ? " custom" : "")
      }
      style={{ width: c.width, height: c.custom?.height }}
    >
      <div
        className="wg-header"
        onDoubleClick={(e) => {
          e.stopPropagation();
          host.onOpen?.(c.id);
        }}
        style={
          drag
            ? {
                position: "absolute",
                left: drag.x,
                top: drag.y,
                width: drag.width,
                height: drag.height,
                zIndex: 2,
              }
            : { background: c.tint }
        }
      >
        {!drag && c.title}
        {!drag && c.headerAction && (
          <span
            className="wg-action nodrag nopan"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {c.headerAction}
          </span>
        )}
      </div>
      {!c.portsBelow && ports}
      <div
        className="wg-body nodrag nopan nowheel"
        onClick={(e) => e.stopPropagation()}
      >
        {c.body}
      </div>
      {c.portsBelow && ports}
    </section>
  );
}
const types = { card: Face };
function Surface(p: EditorProps) {
  const flow = useReactFlow<FlowNode>();
  const store = useStoreApi();
  const surface = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const cancel = useMemo(
    () => () => {
      const state = store.getState();
      if (!state.connectionClickStartHandle && !state.connection.inProgress)
        return false;
      cancelled.current = state.connection.inProgress;
      store.setState({ connectionClickStartHandle: null });
      state.cancelConnection();
      return true;
    },
    [store],
  );
  useLayoutEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [cancel]);
  const [drag, setDrag] = useState(new Map<string, Point>());
  // Preserve measured geometry on controlled updates. Dropping it briefly hides
  // the node on selection and directs a second click to the pane below.
  const dimensions = useRef(
    new Map<string, { width: number; height: number }>(),
  );
  useLayoutEffect(() => {
    const ids = new Set(p.cards.map((n) => n.id));
    for (const key of dimensions.current.keys())
      if (!ids.has(key)) dimensions.current.delete(key);
  }, [p.cards]);
  const api = useMemo(
    () => ({
      fit: () => void flow.fitView({ padding: 0.15, maxZoom: 1 }),
      zoom: (factor: number) => void flow.zoomTo(flow.getZoom() * factor),
      toGraph: flow.screenToFlowPosition,
    }),
    [flow],
  );
  useLayoutEffect(() => {
    p.api?.(api);
  }, [p.api, api]);
  const nodes: FlowNode[] = p.cards.map((card) => ({
    id: card.id,
    type: "card",
    data: { card },
    measured: dimensions.current.get(card.id) ?? {},
    position: drag.get(card.id) ?? card.position,
    selected: p.selection.includes(card.id),
    dragHandle: ".wg-header",
    ariaLabel: card.title,
  }));
  const byId = new Map(p.cards.map((c) => [c.id, c]));
  const edges = p.cables.map(({ from, to }) => ({
    id: JSON.stringify([from.node, from.port, to.node, to.port]),
    source: from.node,
    sourceHandle: from.port,
    target: to.node,
    targetHandle: to.port,
    selectable: false,
    style: {
      stroke: byId.get(from.node)?.outputs.find((x) => x.id === from.port)
        ?.color,
      strokeWidth: 2.2,
    },
  }));
  function menu(e: MouseEvent | globalThis.MouseEvent, node?: string) {
    e.preventDefault();
    p.onMenu?.({ x: e.clientX, y: e.clientY }, node);
  }
  return (
    <Host.Provider value={p}>
      <div
        className="wg-editor"
        ref={surface}
        onContextMenuCapture={(e) => {
          if (cancel()) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDoubleClick={(e) => {
          if (
            e.target instanceof Element &&
            e.target.classList.contains("react-flow__pane")
          ) {
            const screen = { x: e.clientX, y: e.clientY };
            p.onAdd?.(api.toGraph(screen), screen);
          }
        }}
      >
        <ReactFlow<FlowNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={types}
          minZoom={0.08}
          maxZoom={4}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          multiSelectionKeyCode="Shift"
          selectionKeyCode="Shift"
          selectionMode={SelectionMode.Partial}
          onlyRenderVisibleElements={p.cull ?? false}
          fitView={!p.initialView}
          fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
          defaultViewport={p.initialView ?? { x: 0, y: 0, zoom: 1 }}
          onMoveEnd={(_, v) => p.onView?.(v)}
          onNodesChange={(changes) => {
            const selection = new Set(p.selection);
            const moved = new Map<string, Point>();
            let changed = false,
              finished = false;
            for (const c of changes) {
              if (c.type === "dimensions" && c.dimensions)
                dimensions.current.set(c.id, c.dimensions);
              if (c.type === "select") {
                changed = true;
                if (c.selected) selection.add(c.id);
                else selection.delete(c.id);
              }
              if (c.type === "position" && c.position) {
                moved.set(c.id, c.position);
                if (!c.dragging) finished = true;
              }
            }
            if (changed) p.onSelect([...selection]);
            if (moved.size) {
              if (finished) {
                setDrag(new Map());
                p.onMove(moved);
              } else setDrag(moved);
            }
          }}
          onConnectStart={() => {
            cancelled.current = false;
          }}
          onConnectEnd={(event, state) => {
            const aborted = cancelled.current;
            cancelled.current = false;
            const start = state.fromHandle;
            if (
              !p.onCableDrop ||
              aborted ||
              state.isValid ||
              state.toHandle ||
              !start?.id
            )
              return;
            // A touchend event targets the starting socket, even after leaving the pane.
            const point =
              "changedTouches" in event ? event.changedTouches[0] : event;
            if (!point) return;
            const screen = { x: point.clientX, y: point.clientY };
            const hit = surface.current?.ownerDocument.elementFromPoint(
              screen.x,
              screen.y,
            );
            if (
              !hit?.classList.contains("react-flow__pane") ||
              hit.closest(".wg-editor") !== surface.current
            )
              return;
            p.onCableDrop({
              origin: { node: start.nodeId, port: start.id },
              direction: start.type === "source" ? "output" : "input",
              screen,
              position: api.toGraph(screen),
            });
          }}
          onConnect={(c) => {
            if (cancelled.current) return;
            if (c.sourceHandle && c.targetHandle)
              p.onConnect({
                from: { node: c.source, port: c.sourceHandle },
                to: { node: c.target, port: c.targetHandle },
              });
          }}
          onNodeContextMenu={(e, n) => menu(e, n.id)}
          onPaneContextMenu={(e) => menu(e)}
        >
          <Background color="var(--wg-grid,#304052)" gap={20} size={1.25} />
        </ReactFlow>
      </div>
    </Host.Provider>
  );
}
/** Mount with a new React key for each document to reset transient gestures. */
export function Editor(props: EditorProps) {
  return (
    <ReactFlowProvider>
      <Surface {...props} />
    </ReactFlowProvider>
  );
}
