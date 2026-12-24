import {
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
} from "react";

import {
  ReactFlow,
  ConnectionLineType,
  ViewportPortal,
  Background,
  Position,
  SelectionMode,
  useStoreApi,
  useReactFlow,
  ReactFlowProvider,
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
import { type Resize } from "./resize.js";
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
  backdrop?: boolean;
  fixedOpen?: boolean;
  members?: readonly string[];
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
  bounds: () => Bounds[];
  viewport: () => Viewport;
  restore: (v: Viewport) => void;
  arrange: (action: Arrangement) => void;
  fitSelection: () => void;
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
  /** Alt-drag commits once, with source IDs and one snapped graph-space translation. */
  onDuplicate?: (ids: string[], offset: Point) => void;
  onConnect: (c: Cable) => void;
  onDisconnect: (input: Endpoint) => void;
  inspection?: (
    c: Cable,
  ) => { label: string; state: "active" | "inactive" | "unknown" } | undefined;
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
import { Face, Host, type FlowNode } from "./face.js";
export { InputSlot } from "./face.js";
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
  // An empty initial scene has nothing to fit. A queued fit would recenter
  // the camera on the first insertion, overriding its pointer placement.
  const [fitOnMount] = useState(!p.initialView && p.cards.length > 0);
  const [resize, preview] = useState<Resize>();
  const [motion, setMotion] = useState<{
    positions: Map<string, Point>;
    guides: Guide[];
    copy: boolean;
  }>();
  const drag = motion?.copy ? undefined : motion?.positions;
  const guides = motion?.guides;
  const additive = useRef<string[]>([]);
  const gesture = useRef<{
    anchor: string;
    copy: boolean;
    aborted: boolean;
  } | null>(null);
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
    function abortMove() {
      if (!gesture.current) return;
      gesture.current.aborted = true;
      setMotion(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        cancel();
        abortMove();
      }
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", abortMove);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", abortMove);
    };
  }, [cancel]);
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
            ports: [...(bounds?.target ?? []), ...(bounds?.source ?? [])].map(
              (h) => ({
                id: h.id ?? "",
                side: h.position,
                x: h.x + h.width / 2,
                y: h.y + h.height / 2,
                input: h.type === "target",
              }),
            ),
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
      bounds: boxes,
      viewport: flow.getViewport,
      restore: (v) => {
        void flow.setViewport(v);
      },
      arrange(action) {
        const host = current.current;
        const selection = new Set(host.selection);
        const selected = boxes().filter((b) => selection.has(b.id));
        if (selected.length !== selection.size) return;
        const changes = arrange(selected, action);
        if (changes.size) host.onMove(changes);
      },
      fitSelection: () => {
        const ids = current.current.selection;
        void flow.fitView({
          padding: 0.15,
          maxZoom: 1,
          ...(ids.length ? { nodes: ids.map((id) => ({ id })) } : {}),
        });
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
        : (drag?.get(card.id) ?? card.position),
    selected: p.selection.includes(card.id),
    ...(card.custom ? { dragHandle: ".wg-header" } : {}),
    ...(card.backdrop ? { className: "wg-backdrop", zIndex: -1 } : {}),
    ariaLabel: card.title,
  }));
  const byId = new Map(p.cards.map((c) => [c.id, c]));
  const edges: WireEdge[] = p.cables.map((cable) => {
    const { from, to } = cable;
    const inspection = p.inspection?.(cable);
    return {
      type: "wire",
      data: {
        label: inspection?.label,
        layout: options,
        cable: drag ? moveCable(cable, drag, byId) : cable,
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
        strokeWidth: inspection?.state === "active" ? 3 : 2.2,
        opacity: inspection?.state === "inactive" ? 0.22 : 1,
        strokeDasharray: inspection?.state === "inactive" ? "6 6" : undefined,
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
        data-copying={motion?.copy || undefined}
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
          onNodeDragStart={(event, node) => {
            gesture.current = {
              anchor: node.id,
              copy: !!p.onDuplicate && event.altKey,
              aborted: false,
            };
          }}
          onNodeDragStop={() => {
            gesture.current = null;
          }}
          elevateNodesOnSelect={false}
          nodes={nodes}
          edges={edges}
          nodeTypes={types}
          minZoom={0.08}
          maxZoom={4}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          panActivationKeyCode={null}
          panOnDrag
          onSelectionStart={(e) => {
            additive.current = e.shiftKey ? p.selection : [];
          }}
          onSelectionEnd={() => {
            additive.current = [];
          }}
          multiSelectionKeyCode="Shift"
          selectionKeyCode="Shift"
          selectionMode={SelectionMode.Partial}
          onlyRenderVisibleElements={p.cull ?? false}
          fitView={fitOnMount}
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
            if (changed)
              p.onSelect([...new Set([...additive.current, ...selection])]);
            if (moved.size) {
              const action = gesture.current;
              if (finished) {
                gesture.current = null;
                setMotion(undefined);
              }
              if (action?.aborted) return;
              const copy = action?.copy ?? false;
              for (const [id, point] of moved) {
                const parent = byId.get(id);
                if (!parent?.members) continue;
                for (const member of parent.members) {
                  const child = byId.get(member);
                  if (child)
                    moved.set(member, {
                      x: child.position.x + point.x - parent.position.x,
                      y: child.position.y + point.y - parent.position.y,
                    });
                }
              }
              const first = moved.keys().next().value;
              if (!first) return;
              const lead =
                action && moved.has(action.anchor) ? action.anchor : first;
              const move =
                finished && !action
                  ? { positions: moved, guides: [] }
                  : guideMove(
                      moved,
                      options.guides ||
                        (options.snap && options.snapTarget === "guides")
                        ? boxes()
                        : [],
                      lead,
                      options,
                      flow.getZoom(),
                      copy,
                    );
              if (!finished) {
                setMotion({ ...move, copy });
              } else if (copy) {
                const start = byId.get(lead)?.position,
                  end = move.positions.get(lead);
                if (start && end && (end.x !== start.x || end.y !== start.y))
                  p.onDuplicate?.([...moved.keys()], {
                    x: end.x - start.x,
                    y: end.y - start.y,
                  });
              } else {
                if (
                  [...move.positions].some(([id, point]) => {
                    const initial = byId.get(id)?.position;
                    return initial?.x !== point.x || initial.y !== point.y;
                  })
                )
                  p.onMove(move.positions);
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
          {motion?.copy && (
            <ViewportPortal>
              {p.cards.map((card) => {
                const position = motion.positions.get(card.id);
                const size = dimensions.current.get(card.id);
                if (!position || !size) return null;
                return (
                  <div
                    key={card.id}
                    aria-hidden="true"
                    className="wg-copy-preview"
                    style={{ ...size, left: position.x, top: position.y }}
                  >
                    <span>+ {card.title}</span>
                  </div>
                );
              })}
            </ViewportPortal>
          )}
          {!!guides?.length && (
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
