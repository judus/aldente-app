import type { Point } from "../compositions.js";
import type { Bounds } from "./layout.js";

export type Link = { from: string; to: string; branch: boolean; order: number };
type Vertex = {
  box: Bounds;
  parents: Vertex[];
  children: { node: Vertex; link: Link }[];
  rank: number;
  band: number;
  pending: number;
  order: number;
};
type Options = { vertical: boolean; gap: number };

/** Longest-path layers. A branch starts a new band beyond the main path.
 * Only the given movable vertices participate. Others remain obstacles. */
export function layered(
  boxes: Bounds[],
  links: Link[],
  moving: ReadonlySet<string>,
  { vertical, gap }: Options,
) {
  const result = new Map<string, Point>();
  const nodes = new Map<string, Vertex>();
  const fixed = boxes.filter((b) => !moving.has(b.id));
  for (const box of boxes)
    if (moving.has(box.id))
      nodes.set(box.id, {
        box,
        parents: [],
        children: [],
        rank: 0,
        band: 0,
        pending: 0,
        order: Infinity,
      });
  if (!nodes.size || nodes.size !== moving.size)
    throw Error("Wait for every card to finish measuring.");
  for (const link of links) {
    const a = nodes.get(link.from),
      b = nodes.get(link.to);
    if (!a || !b) continue;
    a.children.push({ node: b, link });
    a.order = Math.min(a.order, link.order);
    b.parents.push(a);
    b.pending++;
  }
  const sorted = [...nodes.values()].filter((v) => !v.pending);
  for (const v of sorted) {
    for (const { node, link } of v.children) {
      node.rank = Math.max(node.rank, v.rank + (link.branch ? 0 : 1));
      node.band = Math.max(node.band, v.band + Number(link.branch));
      if (!--node.pending) sorted.push(node);
    }
  }
  if (sorted.length !== nodes.size)
    throw Error("Cannot arrange a cycle without a feedback boundary.");
  // Keep constants beside the first consumers that need them.
  for (const v of [...sorted].reverse()) {
    if (!v.children.length || v.children.some((c) => c.link.branch)) continue;
    const band = Math.min(...v.children.map((c) => c.node.band));
    if (!v.parents.length || v.parents.every((p) => p.band === band))
      v.band = band;
    if (!v.parents.length)
      v.rank = Math.max(0, Math.min(...v.children.map((c) => c.node.rank)) - 1);
  }
  const along = vertical ? "y" : "x",
    across = vertical ? "x" : "y",
    width = vertical ? "height" : "width",
    height = vertical ? "width" : "height";
  fixed.sort((a, b) => a[across] - b[across]);
  const start = Math.min(...sorted.map((v) => v.box[along]));
  let cursor = Math.min(...sorted.map((v) => v.box[across]));
  const visited = new Set<Vertex>();
  for (const first of nodes.values()) {
    if (visited.has(first)) continue;
    const group = new Set([first]);
    for (const v of group) {
      visited.add(v);
      for (const p of v.parents) group.add(p);
      for (const c of v.children) group.add(c.node);
    }
    const widths = new Map<number, number>();
    for (const v of group)
      widths.set(v.rank, Math.max(widths.get(v.rank) ?? 0, v.box[width]));
    const columns = new Map<number, number>();
    let pos = start;
    for (const k of [...widths.keys()].sort((a, b) => a - b)) {
      columns.set(k, pos);
      pos += (widths.get(k) ?? 0) + gap;
    }
    for (const band of [...new Set([...group].map((v) => v.band))].sort(
      (a, b) => a - b,
    )) {
      const rows = new Map<number, number>();
      for (const v of [...group]
        .filter((v) => v.band === band)
        .sort((a, b) => a.rank - b.rank || a.order - b.order)) {
        const x = columns.get(v.rank) ?? start;
        let y = rows.get(v.rank) ?? cursor;
        const box = v.box;
        for (const other of fixed) {
          if (
            x >= other[along] + other[width] + gap / 2 ||
            x + box[width] + gap / 2 <= other[along]
          )
            continue;
          if (
            y < other[across] + other[height] + gap / 2 &&
            y + box[height] + gap / 2 > other[across]
          )
            y = other[across] + other[height] + gap / 2;
        }
        result.set(box.id, vertical ? { x: y, y: x } : { x, y });
        rows.set(v.rank, y + box[height] + gap / 2);
      }
      cursor = Math.max(...rows.values()) + gap / 2;
    }
  }
  return result;
}
