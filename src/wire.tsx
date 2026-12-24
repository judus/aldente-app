import { useState } from "react";
import {
  BaseEdge,
  getBezierPath,
  getStraightPath,
  getSmoothStepPath,
  Position,
  useReactFlow,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import type { Point, Cable } from "./compositions.js";
import { snapPoint, type LayoutOptions } from "./layout.js";
import { useGesture } from "./gesture.js";

type Data = {
  label: string | undefined;
  cable: Cable;
  layout: LayoutOptions;
  change: ((points: Point[]) => void) | undefined;
};
export type WireEdge = Edge<Data, "wire">;

function segment(
  a: Point,
  b: Point,
  style: LayoutOptions["cables"],
  sourcePosition: Position | undefined,
  targetPosition: Position | undefined,
) {
  const backwards = a.x > b.x;
  const ends = {
    sourceX: a.x,
    sourceY: a.y,
    targetX: b.x,
    targetY: b.y,
    sourcePosition:
      sourcePosition ?? (backwards ? Position.Left : Position.Right),
    targetPosition:
      targetPosition ?? (backwards ? Position.Right : Position.Left),
  };
  const fromBottom = sourcePosition === Position.Bottom;
  const toBottom = targetPosition === Position.Bottom;
  if (fromBottom && toBottom && style === "bezier") {
    const depth = Math.max(a.y, b.y) + 54;
    return `M ${a.x} ${a.y} C ${a.x} ${depth} ${b.x} ${depth} ${b.x} ${b.y}`;
  }
  // A line directly across the face hides the connection. Lead away from
  // the bottom row first when the other socket is facing away from it.
  if (
    (fromBottom && toBottom) ||
    (fromBottom &&
      targetPosition === Position.Left &&
      (a.x >= b.x || a.y >= b.y)) ||
    (toBottom &&
      sourcePosition === Position.Right &&
      (a.x >= b.x || a.y <= b.y))
  ) {
    return getSmoothStepPath({
      ...ends,
      offset: 36,
      borderRadius: style === "bezier" ? 24 : style === "smoothstep" ? 10 : 0,
    })[0];
  }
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

export function Wire({
  data,
  style,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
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
          {data.label && <title>{data.label}</title>}
          <BaseEdge
            path={segment(
              points[i - 1] ?? start,
              point,
              layout.cables,
              i === 0 ? sourcePosition : undefined,
              i === points.length ? targetPosition : undefined,
            )}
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
