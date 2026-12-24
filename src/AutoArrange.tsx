import { useState, type RefObject } from "react";
import { Workflow } from "lucide-react";
import {
  layered,
  type Bounds,
  type EditorAPI,
  type Point,
} from "@werft/graph-web";
import type { Scene } from "@werft/graph-model";
import { Modal } from "./Modal.js";
import { items, moveItems } from "./document.js";
import { loopType } from "./loops.js";
import type { Session } from "./useProject.js";

const scopes = ["Scene", "Selection", "Upstream", "Downstream"] as const;
type Scope = (typeof scopes)[number];
function compute(
  g: Scene,
  boxes: Bounds[],
  ids: string[],
  scope: Scope,
  vertical: boolean,
  gap: number,
) {
  if (items(g).length !== boxes.length)
    throw Error("Wait for all cards to finish measuring.");
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const loops = new Set(
    g.nodes.filter((n) => n.type === loopType).map((n) => n.id),
  );
  const links = g.cables
    .filter((c) => !(loops.has(c.to.node) && c.to.port === "return"))
    .map(({ from, to }) => {
      const port = byId
        .get(to.node)
        ?.ports?.find((p) => p.input && p.id === to.port);
      return {
        from: from.node,
        to: to.node,
        order: port?.y ?? 0,
        branch:
          loops.has(from.node) &&
          ["send", "index", "count"].includes(from.port),
      };
    });
  const moving = new Set(scope === "Scene" ? g.nodes.map((n) => n.id) : ids);
  if (scope === "Upstream" || scope === "Downstream") {
    for (const id of moving)
      for (const link of links) {
        const [source, target] =
          scope === "Upstream" ? [link.to, link.from] : [link.from, link.to];
        if (id === source && target) moving.add(target);
      }
  }
  for (const a of g.annotations ?? []) {
    moving.delete(a.id);
    if (a.kind === "frame")
      for (const member of a.members) moving.delete(member);
  }
  if (!moving.size) throw Error("Select unframed nodes to arrange.");
  return layered(boxes, links, moving, { vertical, gap });
}
function Preview({
  boxes,
  positions,
  scene,
}: {
  boxes: Bounds[];
  positions: Map<string, Point>;
  scene: Scene;
}) {
  const next = new Map(
    boxes.map((b) => [b.id, { ...b, ...positions.get(b.id) }]),
  );
  const all = [...next.values()];
  const x = Math.min(...all.map((b) => b.x)) - 25,
    y = Math.min(...all.map((b) => b.y)) - 25;
  const w = Math.max(...all.map((b) => b.x + b.width)) - x + 25,
    h = Math.max(...all.map((b) => b.y + b.height)) - y + 25;
  return (
    <svg aria-label="Layout preview" viewBox={[x, y, w, h].join(" ")}>
      {scene.cables.map(({ from, to }) => {
        const a = next.get(from.node),
          b = next.get(to.node);
        if (!a || !b) return null;
        const f = a.ports?.find((p) => !p.input && p.id === from.port),
          t = b.ports?.find((p) => p.input && p.id === to.port);
        return (
          <line
            key={to.node + "." + to.port}
            stroke="#97bbd5"
            strokeWidth={4}
            x1={a.x + (f?.x ?? a.width)}
            y1={a.y + (f?.y ?? a.height / 2)}
            x2={b.x + (t?.x ?? 0)}
            y2={b.y + (t?.y ?? b.height / 2)}
          />
        );
      })}
      {all.map((b) => (
        <g key={b.id}>
          <rect
            rx={9}
            x={b.x}
            y={b.y}
            width={b.width}
            height={b.height}
            fill={positions.has(b.id) ? "#236487" : "#29374788"}
            stroke="#9dc6db"
            strokeWidth={2}
          />
          <text fill="white" x={b.x + 12} y={b.y + 32} fontSize={22}>
            {(
              scene.nodes.find((n) => n.id === b.id)?.title ??
              scene.nodes
                .find((n) => n.id === b.id)
                ?.type.replace(/_v\d+$/, "") ??
              ""
            ).slice(0, 18)}
          </text>
        </g>
      ))}
    </svg>
  );
}
export function AutoArrange({
  api,
  s,
}: {
  api: RefObject<EditorAPI | null>;
  s: Session;
}) {
  const [snapshot, set] = useState<{ boxes: Bounds[]; scene: Scene }>();
  const [scope, choose] = useState<Scope>("Scene"),
    [vertical, turn] = useState(false),
    [gap, space] = useState(96);
  const close = () => set(undefined);
  let positions: Map<string, Point> | undefined,
    error = "";
  if (snapshot)
    try {
      positions = compute(
        snapshot.scene,
        snapshot.boxes,
        s.ids,
        scope,
        vertical,
        gap,
      );
    } catch (e) {
      error = String(e);
    }
  return (
    <>
      <button
        title="Auto arrange"
        disabled={!s.graph.nodes.length}
        onClick={() => {
          if (api.current) {
            choose(s.ids.length ? "Selection" : "Scene");
            set({ boxes: api.current.bounds(), scene: s.graph });
          }
        }}
      >
        <Workflow />
      </button>
      {snapshot && (
        <Modal title="Auto arrange" close={close}>
          <div className="auto-layout">
            <div>
              <select
                aria-label="Arrange scope"
                value={scope}
                onChange={(e) => choose(e.target.value as Scope)}
              >
                {scopes.map((v) => (
                  <option key={v} disabled={v !== "Scene" && !s.ids.length}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label="Direction"
                value={vertical ? "down" : "right"}
                onChange={(e) => turn(e.target.value === "down")}
              >
                <option value="right">Left to right</option>
                <option value="down">Top to bottom</option>
              </select>
              <label>
                Gap {gap}{" "}
                <input
                  aria-label="Layout gap"
                  type="range"
                  min={40}
                  max={240}
                  step={8}
                  value={gap}
                  onChange={(e) => space(e.target.valueAsNumber)}
                />
              </label>
            </div>
            {positions ? (
              <Preview
                scene={snapshot.scene}
                boxes={snapshot.boxes}
                positions={positions}
              />
            ) : (
              <p>{error}</p>
            )}
            <small>
              Frames, their members and notes stay fixed. Cable waypoints are
              preserved. Preview shows connectivity.
            </small>
            <div>
              <button onClick={close}>Cancel</button>
              <button
                className="run"
                disabled={!positions}
                onClick={() => {
                  const changes = positions;
                  if (!changes) return;
                  if (
                    s.graph !== snapshot.scene ||
                    JSON.stringify(api.current?.bounds()) !==
                      JSON.stringify(snapshot.boxes)
                  ) {
                    s.report("Scene changed. Open Auto arrange again.");
                    close();
                    return;
                  }
                  if (
                    snapshot.boxes.some((b) => {
                      const p = changes.get(b.id);
                      return p && (p.x !== b.x || p.y !== b.y);
                    })
                  )
                    s.edit((g) => moveItems(g, changes));
                  close();
                }}
              >
                Apply layout
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
