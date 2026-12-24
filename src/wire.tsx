import { useState } from "react";
import {
  BaseEdge,
  getBezierPath,
  getStraightPath,
  getSmoothStepPath,
  Position,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import type { Point, Cable } from "./compositions.js";
import { snapPoint, type LayoutOptions } from "./layout.js";
import { useGesture } from "./gesture.js";

type Data = {
  cable: Cable;
  layout: LayoutOptions;
  change: ((points: Point[]) => void) | undefined;
};
export type WireEdge = Edge<Data, "wire">;

function segment(
  a: Point,
  b: Point,
  style: LayoutOptions["cables"],
  first: boolean,
  last: boolean,
  targetPosition: Position,
) {
  const backwards = a.x > b.x;
  const ends = {
    sourceX: a.x,
    sourceY: a.y,
    targetX: b.x,
    targetY: b.y,
    sourcePosition: !first && backwards ? Position.Left : Position.Right,
    targetPosition: last
      ? targetPosition
      : backwards
        ? Position.Right
        : Position.Left,
  };
  switch (style) {
    case "straight":
      return getStraightPath(ends)[0];
    case "bezier":
      return getBezierPath(ends)[0];
    default:
      return getSmoothStepPath({
        ...ends,
        borderRadius: style === "step" ? 0 : 10,
      })[0];
  }
}

// With two right-hand sockets a direct line would disappear behind the source.
// Hand-placed waypoints always take precedence over this automatic route.
function returnPath(
  a: Point,
  b: Point,
  bottom: number,
  style: LayoutOptions["cables"],
  local: boolean,
) {
  const start = `M ${a.x} ${a.y}`;
  const round = style === "bezier" || style === "smoothstep";
  if (local) {
    const dy = b.y - a.y;
    if (round) return `${start} c 52 0 52 ${dy} 0 ${dy}`;
    return `${start} h 36 V ${b.y} H ${b.x}`;
  }
  const left = b.x + 36;
  const right = a.x + 36;
  const y = Math.max(bottom + 24, b.y + 26);
  const r = round
    ? Math.min(
        style === "bezier" ? 20 : 10,
        (right - left) / 2,
        (y - a.y) / 2,
        (y - b.y) / 2,
      )
    : 0;
  return [
    start,
    `H ${right - r} Q ${right} ${a.y} ${right} ${a.y + r}`,
    `V ${y - r} Q ${right} ${y} ${right - r} ${y}`,
    `H ${left + r} Q ${left} ${y} ${left} ${y - r}`,
    `V ${b.y + r} Q ${left} ${b.y} ${left - r} ${b.y}`,
    `H ${b.x}`,
  ].join(" ");
}

export function Wire({
  data,
  style,
  sourceX,
  sourceY,
  targetX,
  targetY,
  targetPosition,
  source,
  target,
}: EdgeProps<WireEdge>) {
  const [preview, setPreview] = useState<Point[]>();
  const gesture = useGesture();
  const flow = useReactFlow();
  if (!data) throw Error("Missing wire data");
  const { layout, change } = data;
  const points = preview ?? data.cable.waypoints ?? [];
  const start = { x: sourceX, y: sourceY },
    end = { x: targetX, y: targetY };
  const position = (event: {
    clientX: number;
    clientY: number;
    altKey: boolean;
  }) => {
    const p = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    return event.altKey ? p : snapPoint(p, layout);
  };
  const automatic =
    targetPosition === Position.Right && !points.length && sourceX >= targetX;
  const bottom = useStore((state) => {
    if (!automatic) return 0;
    const n = state.nodeLookup.get(source);
    return n
      ? n.internals.positionAbsolute.y + (n.measured.height ?? 0)
      : sourceY;
  });
  return (
    <>
      {[...points, end].map((point, i) => (
        <g
          key={i}
          className="wg-segment"
          onDoubleClick={(event) => {
            if (!change || points.length >= 64) return;
            event.stopPropagation();
            const next = [...points];
            next.splice(i, 0, position(event));
            change(next);
          }}
        >
          <BaseEdge
            path={
              automatic
                ? returnPath(
                    start,
                    end,
                    bottom,
                    layout.cables,
                    source === target,
                  )
                : segment(
                    points[i - 1] ?? start,
                    point,
                    layout.cables,
                    i === 0,
                    i === points.length,
                    targetPosition,
                  )
            }
            style={style}
            interactionWidth={16}
          />
        </g>
      ))}
      {points.map((point, i) => (
        <circle
          key={i}
          className="wg-waypoint nodrag nopan"
          cx={point.x}
          cy={point.y}
          r={6}
          stroke={style?.stroke}
          onDoubleClick={(event) => {
            event.stopPropagation();
            change?.(points.filter((_, j) => i !== j));
          }}
          onPointerDown={(event) => {
            if (!change) return;
            let next: Point[] | undefined;
            gesture(event, {
              move(e) {
                const p = position(e);
                next = points.map((q, j) => (i === j ? p : q));
                setPreview(next);
              },
              finish(commit) {
                setPreview(undefined);
                if (commit && next) change(next);
              },
            });
          }}
        >
          <title>Drag waypoint · Double-click to remove</title>
        </circle>
      ))}
    </>
  );
}
