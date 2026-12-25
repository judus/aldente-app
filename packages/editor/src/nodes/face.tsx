import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  Handle,
  Position,
  useNodeConnections,
  useUpdateNodeInternals,
  useStoreApi,
  useStore,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import type { EditorProps, Card, Port } from "../editor/contracts.js";
import { defaultLayout } from "../layout/layout.js";
import { Grips, type Resize } from "./resize.js";
export type FlowNode = Node<
  { card: Card; preview: (resize: Resize | undefined) => void },
  "card"
>;
export const Host = createContext<EditorProps | null>(null);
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
  return <div className="aldente-input-slot" ref={ref} />;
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
        "aldente-port " + (input ? "in" : "out") + (port.at ? " exact" : "")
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
        <svg
          className="aldente-socket"
          viewBox="-9 -9 18 18"
          aria-hidden="true"
        >
          <circle className="aldente-socket-halo" />
          <circle className="aldente-socket-ring" />
          {connections.length > 0 && <circle className="aldente-socket-dot" />}
        </svg>
      </Handle>
    </div>
  );
}
// Pick the higher contrast foreground for user-supplied sRGB colours.
function foreground(tint?: string) {
  if (!tint || !/^#[0-9a-f]{6}$/i.test(tint)) return;
  const linear = (i: number) => {
    const v = parseInt(tint.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5) > 0.179
    ? "#000"
    : "#fff";
}
export function Face({ data, selected }: NodeProps<FlowNode>) {
  const { card: c } = data;
  const host = useHost();
  const update = useUpdateNodeInternals();
  const store = useStoreApi();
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
    // React Flow measures the whole scene on mount. Measuring one inline
    // socket earlier would fit the initial camera to that card alone.
    if (store.getState().nodeLookup.get(c.id)?.internals.handleBounds)
      update(c.id);
  }, [c.id, layout, store, update, visible]);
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
    <div className="aldente-ports">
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
        "aldente-card" + (selected ? " chosen" : "") + (drag ? " custom" : "")
      }
      data-warning={c.warning ? true : undefined}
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
        className="aldente-header"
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
            : { background: c.tint, color: foreground(c.tint) }
        }
      >
        {!drag && (
          <span className="aldente-title" title={c.title}>
            {c.title}
          </span>
        )}
        {!drag && (c.headerAction || (!c.fixedOpen && host.onCollapse)) && (
          <span
            className="aldente-action nodrag nopan"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {c.headerAction}
            {!c.fixedOpen && host.onCollapse && (
              <button
                type="button"
                className="aldente-fold"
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
      {c.warning && <div className="aldente-card-warning">{c.warning}</div>}
      {!c.portsBelow && ports}
      <div
        className="aldente-body nopan nowheel"
        ref={body}
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest(".nodrag"))
            e.stopPropagation();
        }}
      >
        <SlotContext.Provider value={register}>{c.body}</SlotContext.Provider>
      </div>
      {c.portsBelow && ports}
      {row.length > 0 && <div className="aldente-bottom-ports">{row}</div>}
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
