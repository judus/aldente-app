import type { Project, Scene } from "@maduser/aldente-app/graph";
import {
  gridStep,
  snapPoint,
  type Bounds,
  type LayoutOptions,
  type Point,
} from "@maduser/aldente-app/editor";
import { translateCable } from "@maduser/aldente-app/compositions";
import { uid } from "./blocks.js";
import {
  selectedDefinitions,
  installDefinitions,
} from "../compositions/compositionLibrary.js";
import { items } from "./document.js";

// Include a frame's contents once, even when they were explicitly selected too.
function fragment(g: Scene, ids: string[]) {
  const selected = new Set(ids);
  const annotations = g.annotations?.filter((a) => selected.has(a.id)) ?? [];
  for (const a of annotations)
    if (a.kind === "frame") for (const id of a.members) selected.add(id);
  return {
    nodes: g.nodes.filter((n) => selected.has(n.id)),
    annotations,
    cables: g.cables.filter((c) => selected.has(c.to.node)),
  };
}

function insert(g: Scene, source: Scene, offset: Point, sameScene: boolean) {
  const copy = structuredClone(source);
  const incoming = new Set(sameScene ? g.nodes.map((n) => n.id) : []);
  const map = new Map<string, string>();
  for (const item of items(copy)) {
    const id = uid();
    map.set(item.id, id);
    item.id = id;
    item.position.x += offset.x;
    item.position.y += offset.y;
  }
  function rename(id: string) {
    const key = map.get(id);
    if (!key) throw Error("Missing copied item");
    return key;
  }
  g.nodes.push(...copy.nodes);
  for (const a of copy.annotations ?? []) {
    if (a.kind === "frame") a.members = a.members.map(rename);
    (g.annotations ??= []).push(a);
  }
  for (const c of copy.cables) {
    // External IDs are meaningful only within the original workflow and scene.
    if (!map.has(c.from.node) && !incoming.has(c.from.node)) continue;
    g.cables.push({
      ...translateCable(c, offset),
      from: { ...c.from, node: map.get(c.from.node) ?? c.from.node },
      to: { ...c.to, node: rename(c.to.node) },
    });
  }
  return [...map.values()];
}

export function duplicate(g: Scene, ids: string[], offset: Point) {
  return insert(g, fragment(g, ids), offset, true);
}

export function copySelection(
  doc: Project,
  g: Scene,
  ids: string[],
  origin: string,
  bounds: Bounds[],
) {
  const source = fragment(g, ids);
  const selected = new Set(items(source).map((n) => n.id));
  const boxes = bounds.filter((b) => selected.has(b.id));
  if (!boxes.length || boxes.length !== selected.size)
    throw Error("Wait for the selection to finish measuring.");
  const center = {
    x:
      (Math.min(...boxes.map((b) => b.x)) +
        Math.max(...boxes.map((b) => b.x + b.width))) /
      2,
    y:
      (Math.min(...boxes.map((b) => b.y)) +
        Math.max(...boxes.map((b) => b.y + b.height))) /
      2,
  };
  return structuredClone({
    origin,
    source,
    center,
    definitions: selectedDefinitions(doc, source.nodes),
  });
}
export type SelectionClip = ReturnType<typeof copySelection>;

// Stagger repeated inserts without changing the spacing within a group.
export function placement(g: Scene, at: Point, layout: LayoutOptions) {
  const position = snapPoint(at, layout);
  const shift = gridStep(layout)
    ? Math.ceil(36 / layout.spacing) * layout.spacing
    : 36;
  const existing = items(g);
  while (
    existing.some(
      (a) =>
        Math.abs(position.x - a.position.x) < 16 &&
        Math.abs(position.y - a.position.y) < 16,
    )
  ) {
    position.x += shift;
    position.y += shift;
  }
  return position;
}

export function pasteSelection(
  doc: Project,
  g: Scene,
  clip: SelectionClip,
  destination: string,
  at: Point,
  layout: LayoutOptions,
) {
  const anchor = items(clip.source)[0];
  if (!anchor) throw Error("Empty selection");
  const position = placement(
    g,
    {
      x: at.x - clip.center.x + anchor.position.x,
      y: at.y - clip.center.y + anchor.position.y,
    },
    layout,
  );
  installDefinitions(doc, clip.definitions);
  return insert(
    g,
    clip.source,
    {
      x: position.x - anchor.position.x,
      y: position.y - anchor.position.y,
    },
    clip.origin === destination,
  );
}
