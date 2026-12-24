import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ReactFlow,
  ConnectionLineType,
  ViewportPortal,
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
import { translateCable } from "./compositions.js";
import {
  arrange,
  defaultLayout,
  guideMove,
  type Arrangement,
  type LayoutOptions,
  type Size,
  type Bounds,
  type Guide,
} from "./layout.js";
import { Grips, type Resize } from "./resize.js";
import { Wire, type WireEdge } from "./wire.js";
export type { Viewport };
export type Port = {
  id: string;
  label: string;
  color: string;
  at?: Point;
};
export type Card = {
  id: string;
  position: Point;
  title: string;
  headerAction?: ReactNode;
  inputs: Port[];
  outputs: Port[];
  bottomPorts?: readonly string[] | undefined;
  width: number;
  size?: Size | undefined;
  collapsed?: boolean | undefined;
  minimum?: Size;
  tint?: string;
  body: ReactNode;
  portsBelow?: boolean;
  custom?: { height: number; drag: Point & { width: number; height: number } };
};
export type EditorAPI = {
  arrange: (action: Arrangement) => void;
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
  layout?: LayoutOptions;
  onCollapse?: (id: string, collapsed: boolean) => void;
  onResize?: (id: string, position: Point, size?: Size) => void;
  onWaypoints?: (cable: Cable, points: Point[]) => void;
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
type FlowNode = Node<
  { card: Card; preview: (resize: Resize | undefined) => void },
  "card"
>;
const Host = createContext<EditorProps | null>(null);
function useHost() {
  const p = useContext(Host);
  if (!p) throw Error("Missing editor");
  return p;
}
type SlotRef = (id: string, slot: HTMLDivElement | null) => void;
const SlotContext = createContext<SlotRef | null>(null);

/** Place an existing input beside arbitrary body content, without adding a second port. */
export function InputSlot({ id }: { id: string }) {
  const register = useContext(SlotContext);
  const ref = useCallback(
    (slot: HTMLDivElement | null) => {
      if (!register) throw Error("InputSlot requires a card body");
      register(id, slot);
    },
    [id, register],
  );
  return <div className="wg-input-slot" ref={ref} />;
}

function useInputSlots() {
  const slots = useRef(new Map<string, HTMLDivElement>());
  const [visible, setVisible] = useState<ReadonlyMap<string, HTMLDivElement>>(
    () => new Map(),
  );
  const refresh = useCallback(() => {
    const open = new Map<string, HTMLDivElement>();
    for (const [id, slot] of slots.current)
      if (!slot.closest("details:not([open])")) open.set(id, slot);
    setVisible(open);
  }, []);
  const register = useCallback<SlotRef>(
    (id, slot) => {
      if (slot) {
        if (slots.current.has(id)) throw Error("Duplicate input slot " + id);
        slots.current.set(id, slot);
      } else slots.current.delete(id);
      refresh();
    },
    [refresh],
  );
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = body.current;
    // Native details toggles do not bubble. A fixed-height card may not resize.
    root?.addEventListener("toggle", refresh, true);
    return () => root?.removeEventListener("toggle", refresh, true);
  }, [refresh]);
  return { visible, register, body };
}

function Socket({
  node,
  port,
  input,
  inline = false,
  bottom = false,
}: {
  node: string;
  port: Port;
  input: boolean;
  inline?: boolean;
  bottom?: boolean;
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
      {!inline && !port.at && <span>{port.label}</span>}
      <Handle
        id={port.id}
        type={handleType}
        data-connected={connections.length > 0}
        position={
          bottom ? Position.Bottom : input ? Position.Left : Position.Right
        }
        aria-label={port.label}
      >
        <svg className="wg-socket" viewBox="-9 -9 18 18" aria-hidden="true">
          <circle className="wg-socket-halo" />
          <circle className="wg-socket-ring" />
          {connections.length > 0 && <circle className="wg-socket-dot" />}
        </svg>
      </Handle>
    </div>
  );
}
function Face({ data, selected }: NodeProps<FlowNode>) {
  const { card: c } = data;
  const host = useHost();
  const update = useUpdateNodeInternals();
  const { visible, register, body } = useInputSlots();
  const layout = JSON.stringify([
    c.inputs,
    c.outputs,
    c.portsBelow,
    c.bottomPorts,
    c.custom,
    c.width,
    c.size,
    c.collapsed,
    (host.layout ?? defaultLayout).density,
  ]);
  const lastLayout = useRef({ layout, visible });
  useLayoutEffect(() => {
    if (
      lastLayout.current.layout === layout &&
      lastLayout.current.visible === visible
    )
      return;
    lastLayout.current = { layout, visible };
    update(c.id);
  }, [c.id, layout, update, visible]);
  const ids = c.bottomPorts ?? [];
  const bottom = new Set(ids);
  const left = c.inputs.filter((p) => !bottom.has(p.id));
  const right = c.outputs.filter((p) => !bottom.has(p.id));
  const row = ids.map((id) => {
    const input = c.inputs.find((p) => p.id === id);
    const output = c.outputs.find((p) => p.id === id);
    const port = input ?? output;
    if (
      !port ||
      (input && output) ||
      bottom.size !== ids.length ||
      port.at ||
      c.custom
    )
      throw Error(
        "Each bottom port must name one distinct socket on a standard card.",
      );
    return <Socket key={id} node={c.id} port={port} input={!!input} bottom />;
  });
  const ports = (
    <div className="wg-ports">
      {[left, right].map((list, i) => (
        <div key={i}>
          {list.map((p) => {
            const slot = i === 0 && !c.collapsed && !p.at && visible.get(p.id);
            if (slot)
              return createPortal(
                <Socket node={c.id} port={p} input inline />,
                slot,
                p.id,
              );
            return <Socket key={p.id} node={c.id} port={p} input={i === 0} />;
          })}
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
      data-collapsed={!!c.collapsed}
      data-sized={!!c.size?.height && !c.collapsed}
      style={{
        width: Math.max(c.minimum?.width ?? 0, c.size?.width ?? c.width),
        height: c.custom?.height,
        minHeight: c.collapsed
          ? 0
          : Math.max(c.size?.height ?? 0, c.minimum?.height ?? 0),
      }}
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
        {!drag && (
          <span className="wg-title" title={c.title}>
            {c.title}
          </span>
        )}
        {!drag && (c.headerAction || host.onCollapse) && (
          <span
            className="wg-action nodrag nopan"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {c.headerAction}
            {host.onCollapse && (
              <button
                type="button"
                className="wg-fold"
                aria-expanded={!c.collapsed}
                title={c.collapsed ? "Expand node" : "Collapse node"}
                aria-label={(c.collapsed ? "Expand " : "Collapse ") + c.title}
                onClick={() => host.onCollapse?.(c.id, !c.collapsed)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                >
                  <path
                    d="M4 6l4 4 4-4"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </span>
        )}
      </div>
      {!c.portsBelow && ports}
      <div
        className="wg-body nodrag nopan nowheel"
        ref={body}
        onClick={(e) => e.stopPropagation()}
      >
        <SlotContext.Provider value={register}>{c.body}</SlotContext.Provider>
      </div>
      {c.portsBelow && ports}
      {row.length > 0 && <div className="wg-bottom-ports">{row}</div>}
      {selected && !c.collapsed && !c.custom && host.onResize && (
        <Grips
          card={c}
          options={host.layout ?? defaultLayout}
          preview={data.preview}
          save={host.onResize}
        />
      )}
    </section>
  );
}
export function moveCable(
  cable: Cable,
  positions: Map<string, Point>,
  cards: Map<string, { position: Point }>,
) {
  if (!cable.waypoints) return cable;
  function shift(id: string) {
    const start = cards.get(id)?.position,
      end = positions.get(id);
    return start && end
      ? { x: end.x - start.x, y: end.y - start.y }
      : undefined;
  }
  const a = shift(cable.from.node),
    b = shift(cable.to.node);
  return a && b && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6
    ? translateCable(cable, a)
    : cable;
}
const types = { card: Face };
const edgeTypes = { wire: Wire };
const lines = {
  bezier: ConnectionLineType.Bezier,
  straight: ConnectionLineType.Straight,
  step: ConnectionLineType.Step,
  smoothstep: ConnectionLineType.SmoothStep,
};
function Surface(p: EditorProps) {
  const flow = useReactFlow<FlowNode>();
  const store = useStoreApi();
  const surface = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const options = p.layout ?? defaultLayout;
  const [resize, preview] = useState<Resize>();
  const [guides, show] = useState<Guide[]>([]);
  const alt = useRef(false);
  const anchor = useRef("");
  useLayoutEffect(() => {
    function modifier(e: KeyboardEvent | globalThis.MouseEvent) {
      alt.current = e.altKey;
    }
    function clear() {
      alt.current = false;
    }
    window.addEventListener("mousemove", modifier, true);
    window.addEventListener("keydown", modifier);
    window.addEventListener("keyup", modifier);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("mousemove", modifier, true);
      window.removeEventListener("keydown", modifier);
      window.removeEventListener("keyup", modifier);
      window.removeEventListener("blur", clear);
    };
  }, []);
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
  const current = useRef(p);
  useLayoutEffect(() => {
    current.current = p;
  }, [p]);
  const boxes = useMemo(
    () => (): Bounds[] => {
      return current.current.cards.flatMap((c) => {
        const node = flow.getInternalNode(c.id);
        if (!node?.measured.width || !node.measured.height) return [];
        const bounds = node.internals.handleBounds;
        return [
          {
            id: c.id,
            ...c.position,
            width: node.measured.width,
            height: node.measured.height,
            inputs:
              bounds?.target
                ?.filter((h) => h.position === Position.Left)
                .map((h) => h.y + h.height / 2) ?? [],
            outputs:
              bounds?.source
                ?.filter((h) => h.position === Position.Right)
                .map((h) => h.y + h.height / 2) ?? [],
          },
        ];
      });
    },
    [flow],
  );
  const api = useMemo<EditorAPI>(
    () => ({
      arrange(action) {
        const host = current.current;
        const selection = new Set(host.selection);
        const selected = boxes().filter((b) => selection.has(b.id));
        if (selected.length !== selection.size) return;
        const changes = arrange(selected, action);
        if (changes.size) host.onMove(changes);
      },
      fit: () => void flow.fitView({ padding: 0.15, maxZoom: 1 }),
      zoom: (factor: number) => void flow.zoomTo(flow.getZoom() * factor),
      toGraph: flow.screenToFlowPosition,
    }),
    [flow, boxes],
  );
  useLayoutEffect(() => {
    p.api?.(api);
  }, [p.api, api]);
  const nodes: FlowNode[] = p.cards.map((card) => ({
    id: card.id,
    type: "card",
    data: {
      card: resize?.id === card.id ? { ...card, size: resize.size } : card,
      preview,
    },
    measured: dimensions.current.get(card.id) ?? {},
    position:
      resize?.id === card.id
        ? resize.position
        : (drag.get(card.id) ?? card.position),
    selected: p.selection.includes(card.id),
    dragHandle: ".wg-header",
    ariaLabel: card.title,
  }));
  const byId = new Map(p.cards.map((c) => [c.id, c]));
  const edges: WireEdge[] = p.cables.map((cable) => {
    const { from, to } = cable;
    return {
      type: "wire",
      data: {
        layout: options,
        cable: moveCable(cable, drag, byId),
        change: p.onWaypoints
          ? (points: Point[]) => p.onWaypoints?.(cable, points)
          : undefined,
      },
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
    };
  });
  function menu(e: MouseEvent | globalThis.MouseEvent, node?: string) {
    e.preventDefault();
    p.onMenu?.({ x: e.clientX, y: e.clientY }, node);
  }
  return (
    <Host.Provider value={p}>
      <div
        className="wg-editor"
        data-density={options.density}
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
        <ReactFlow<FlowNode, WireEdge>
          connectionLineType={lines[options.cables]}
          edgeTypes={edgeTypes}
          onNodeDragStart={(_, n) => {
            anchor.current = n.id;
          }}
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
              const first = moved.keys().next().value;
              if (!first) return;
              const lead = moved.has(anchor.current) ? anchor.current : first;
              const move =
                alt.current || (finished && !anchor.current)
                  ? { positions: moved, guides: [] }
                  : guideMove(
                      moved,
                      options.guides ? boxes() : [],
                      lead,
                      options,
                      flow.getZoom(),
                    );
              if (finished) {
                anchor.current = "";
                setDrag(new Map());
                show([]);
                if (
                  [...move.positions].some(([id, point]) => {
                    const initial = byId.get(id)?.position;
                    return initial?.x !== point.x || initial.y !== point.y;
                  })
                )
                  p.onMove(move.positions);
              } else {
                setDrag(move.positions);
                show(move.guides);
              }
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
          {options.grid && (
            <Background
              color="var(--wg-grid,#304052)"
              gap={options.spacing}
              size={1.25}
            />
          )}
          {!!guides.length && (
            <ViewportPortal>
              {guides.map((g) => (
                <div
                  key={g.axis}
                  className={"wg-guide " + g.axis + (g.socket ? " socket" : "")}
                  style={
                    g.axis === "x"
                      ? {
                          left: g.value,
                          top: g.start - 12,
                          height: g.end - g.start + 24,
                        }
                      : {
                          left: g.start - 12,
                          top: g.value,
                          width: g.end - g.start + 24,
                        }
                  }
                />
              ))}
            </ViewportPortal>
          )}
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
