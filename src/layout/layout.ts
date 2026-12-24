import type { Point } from "../compositions.js";
export type Size = { width: number; height?: number | undefined };
export type Bounds = Point & {
  id: string;
  width: number;
  height: number;
  ports?: { id: string; side: string; x: number; y: number; input: boolean }[];
  inputs: number[];
  outputs: number[];
};
export type Arrangement =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "horizontal"
  | "vertical";
export const nodeDensities = ["comfortable", "compact", "dense"] as const;
export type LayoutOptions = {
  density: (typeof nodeDensities)[number];
  grid: boolean;
  spacing: number;
  snap: boolean;
  snapTarget: "grid" | "guides";
  guides: boolean;
  cables: "bezier" | "straight" | "step" | "smoothstep";
};
export const defaultLayout: LayoutOptions = {
  density: "compact",
  grid: true,
  spacing: 20,
  snap: false,
  snapTarget: "grid",
  guides: true,
  cables: "bezier",
};
export function gridStep(options: LayoutOptions) {
  return options.snap && options.snapTarget === "grid" ? options.spacing : 0;
}
export function snapPoint(p: Point, options: LayoutOptions): Point {
  const step = gridStep(options);
  if (!step) return p;
  return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step };
}

/** Clamp only the dragged edge. The opposite edge can start off-grid. */
export function resizeAxis(
  origin: number,
  length: number,
  delta: number,
  leading: boolean,
  minimum: number,
  step: number,
) {
  const fixed = leading ? origin + length : origin;
  const moving = (leading ? origin : origin + length) + delta;
  const target = step ? Math.round(moving / step) * step : moving;
  const proposed = leading ? fixed - target : target - fixed;
  const extent = Math.max(
    minimum,
    Math.min(8192, step ? proposed : Math.round(proposed)),
  );
  return { origin: leading ? fixed - extent : origin, extent };
}

export function arrange(boxes: Bounds[], action: Arrangement) {
  const changes = new Map<string, Point>();
  const axis = ["top", "middle", "bottom", "vertical"].includes(action)
    ? "y"
    : "x";
  const extent = axis === "x" ? "width" : "height";
  const distribution = action === "horizontal" || action === "vertical";
  if (boxes.length < (distribution ? 3 : 2)) return changes;
  const start = Math.min(...boxes.map((b) => b[axis]));
  const end = Math.max(...boxes.map((b) => b[axis] + b[extent]));
  const gap = Math.max(
    0,
    (end - start - boxes.reduce((sum, b) => sum + b[extent], 0)) /
      (boxes.length - 1),
  );
  const fraction =
    action === "center" || action === "middle"
      ? 0.5
      : action === "right" || action === "bottom"
        ? 1
        : 0;
  let cursor = start;
  for (const box of [...boxes].sort((a, b) => a[axis] - b[axis])) {
    const value = distribution
      ? cursor
      : start + fraction * (end - start - box[extent]);
    if (Math.abs(value - box[axis]) > 1e-6)
      changes.set(box.id, { x: box.x, y: box.y, [axis]: value });
    cursor += box[extent] + gap;
  }
  return changes;
}

export type Guide = {
  axis: "x" | "y";
  value: number;
  start: number;
  end: number;
  socket: boolean;
};
type Match = Guide & { delta: number };
function nearest(
  axis: "x" | "y",
  box: Bounds,
  others: Bounds[],
  tolerance: number,
): Match | undefined {
  const along = axis === "x" ? "y" : "x",
    length = axis === "x" ? "height" : "width";
  const size = axis === "x" ? "width" : "height";
  let best: Match | undefined;
  for (const b of others) {
    const compare = (source: number, target: number, socket: boolean) => {
      const delta = target - source,
        error = Math.abs(delta);
      if (
        error > tolerance ||
        (best &&
          (error > Math.abs(best.delta) ||
            (error === Math.abs(best.delta) && (!socket || best.socket))))
      )
        return;
      best = {
        axis,
        value: target,
        delta,
        socket,
        start: Math.min(box[along], b[along]),
        end: Math.max(box[along] + box[length], b[along] + b[length]),
      };
    };
    for (const fraction of [0, 0.5, 1])
      compare(
        box[axis] + fraction * box[size],
        b[axis] + fraction * b[size],
        false,
      );
    if (axis === "y") {
      for (const input of box.inputs)
        for (const output of b.outputs)
          compare(box.y + input, b.y + output, true);
      for (const output of box.outputs)
        for (const input of b.inputs)
          compare(box.y + output, b.y + input, true);
    }
  }
  return best;
}

/** Snap a single anchor, preserving every relative offset in the selection. */
export function guideMove(
  moved: Map<string, Point>,
  boxes: Bounds[],
  anchor: string,
  options: LayoutOptions,
  zoom: number,
  copying = false,
) {
  const guides: Guide[] = [];
  const point = moved.get(anchor);
  if (!point) return { positions: moved, guides };
  const snapped = snapPoint(point, options);
  const shift = { x: snapped.x - point.x, y: snapped.y - point.y };
  const box = boxes.find((b) => b.id === anchor);
  const magnetic = options.snap && options.snapTarget === "guides";
  if ((options.guides || magnetic) && box) {
    const stationary = copying ? boxes : boxes.filter((b) => !moved.has(b.id));
    for (const axis of ["x", "y"] as const) {
      const match = nearest(
        axis,
        { ...box, ...snapped },
        stationary,
        magnetic ? 5 / zoom : 0.5 / zoom,
      );
      if (match) {
        if (options.guides) guides.push(match);
        if (magnetic) shift[axis] += match.delta;
      }
    }
  }
  const positions = new Map<string, Point>();
  for (const [id, p] of moved)
    positions.set(id, { x: p.x + shift.x, y: p.y + shift.y });
  return { positions, guides };
}
