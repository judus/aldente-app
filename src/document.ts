import { moveCable, type Point } from "@werft/graph-web";
import { loopPorts } from "./loops.js";
import { block, uid } from "./blocks.js";
import { localize } from "./compositionLibrary.js";
import {
  definition,
  find,
  instantiate,
  rebind,
  type Scene,
  type Project,
} from "@werft/graph-model";
import {
  translateCable,
  extract,
  expand,
  same,
  type Cable,
  type Endpoint,
  type Binding,
} from "@werft/graph-web/compositions";
export function scene(doc: Project, key: string): Scene {
  return key ? definition(doc, key).graph : doc.root;
}
export function items(g: Scene) {
  return [...g.nodes, ...(g.annotations ?? [])];
}
export function empty(g: Scene) {
  return !g.nodes.length && !g.annotations?.length;
}
export function moveItems(g: Scene, positions: Map<string, Point>) {
  const nodes = new Map(g.nodes.map((n) => [n.id, n]));
  g.cables = g.cables.map((c) => moveCable(c, positions, nodes));
  for (const n of items(g)) n.position = positions.get(n.id) ?? n.position;
}
export function remove(g: Scene, ids: string[]) {
  if (g.annotations) {
    g.annotations = g.annotations.filter((a) => !ids.includes(a.id));
    for (const a of g.annotations)
      if (a.kind === "frame")
        a.members = a.members.filter((id) => !ids.includes(id));
  }
  g.cables = g.cables.filter(
    (c) => !ids.includes(c.from.node) && !ids.includes(c.to.node),
  );
  g.nodes = g.nodes.filter((n) => !ids.includes(n.id));
}
export function duplicate(g: Scene, ids: string[], offset = { x: 45, y: 55 }) {
  const members =
    g.annotations?.flatMap((a) =>
      a.kind === "frame" && ids.includes(a.id) ? a.members : [],
    ) ?? [];
  const map = new Map(
    [...new Set([...ids, ...members])].map((id) => [id, uid()]),
  );
  const rename = (node: string) => {
    const key = map.get(node);
    if (!key) throw Error("Missing copy");
    return key;
  };
  for (const n of g.nodes.filter((n) => map.has(n.id)))
    g.nodes.push({
      ...structuredClone(n),
      id: rename(n.id),
      position: { x: n.position.x + offset.x, y: n.position.y + offset.y },
    });
  for (const a of g.annotations?.filter((a) => map.has(a.id)) ?? []) {
    const copy = structuredClone(a);
    copy.id = rename(a.id);
    copy.position.x += offset.x;
    copy.position.y += offset.y;
    if (copy.kind === "frame") copy.members = copy.members.map(rename);
    g.annotations?.push(copy);
  }
  for (const c of g.cables.filter((c) => map.has(c.to.node)))
    g.cables.push({
      ...translateCable(c, offset),
      from: map.has(c.from.node)
        ? { ...c.from, node: rename(c.from.node) }
        : c.from,
      to: { ...c.to, node: rename(c.to.node) },
    });
  return [...map.values()];
}
export function compose(
  doc: Project,
  key: string,
  ids: string[],
  name: string,
) {
  const parent = key ? definition(doc, key) : doc.interface;
  const g = scene(doc, key);
  const selected = new Set(ids);
  ids = g.nodes.filter((n) => selected.has(n.id)).map((n) => n.id);
  const annotations =
    g.annotations?.filter((a) =>
      a.kind === "note"
        ? selected.has(a.id)
        : a.members.length > 0 && a.members.every((id) => selected.has(id)),
    ) ?? [];
  if (g.annotations) {
    g.annotations = g.annotations.filter((a) => !annotations.includes(a));
    for (const a of g.annotations)
      if (a.kind === "frame")
        a.members = a.members.filter((id) => !selected.has(id));
  }
  const positions = ids.map((id) => find(g, id).position);
  const d = uid();
  const instance = block(d, {
    x: Math.min(...positions.map((p) => p.x)),
    y: Math.min(...positions.map((p) => p.y)),
  });
  const { inner, outer, boundary, updated } = extract(
    g,
    new Set(ids),
    instance,
    parent,
  );
  for (const { side, target } of loopPorts(inner)) {
    if (!boundary[side].some((b) => same(b.target, target)))
      boundary[side].push({ id: uid(), target });
  }
  const parameters: Binding[] = [];
  if (parent) {
    Object.assign(parent, updated);
    parent.parameters = rebind(parent.parameters, (e) => {
      if (!ids.includes(e.node)) return e;
      const id = uid();
      parameters.push({ id, target: e });
      return { node: instance.id, port: id };
    });
  }
  Object.assign(g, outer);
  doc.definitions.push({
    id: d,
    name,
    graph: { ...inner, ...(annotations.length ? { annotations } : {}) },
    ...boundary,
    parameters,
  });
  return instance.id;
}
export function unpack(doc: Project, key: string, id: string) {
  const g = scene(doc, key);
  const n = find(g, id);
  const original = definition(doc, n.type);
  // Expanded children must never expose private definitions from a pinned tree.
  const d = original.publication ? localize(doc, n) : original;
  const result = expand(g, id, instantiate(d, n), d, uid);
  const parent = key ? definition(doc, key) : doc.interface;
  if (parent) {
    for (const side of ["inputs", "outputs", "parameters"] as const)
      parent[side] = rebind(parent[side], (e) => result.resolve(e, d[side]));
  }
  const dx = n.position.x - Math.min(...d.graph.nodes.map((b) => b.position.x)),
    dy = n.position.y - Math.min(...d.graph.nodes.map((b) => b.position.y));
  for (const a of g.annotations ?? [])
    if (a.kind === "frame") a.members = a.members.filter((m) => m !== id);
  for (const a of d.graph.annotations ?? []) {
    const copy = structuredClone(a);
    copy.id = uid();
    copy.position.x += dx;
    copy.position.y += dy;
    if (copy.kind === "frame")
      copy.members = copy.members.map(result.renameNode);
    (g.annotations ??= []).push(copy);
  }
  Object.assign(g, result.graph);
  if (original.publication)
    doc.definitions = doc.definitions.filter((x) => x.id !== d.id);
}
export function expose(
  doc: Project,
  key: string,
  side: "inputs" | "outputs" | "parameters",
  e: Endpoint,
) {
  const d = definition(doc, key);
  const b = d[side].find((p) => same(p.target, e));
  if (!b) {
    d[side].push({ id: uid(), target: e });
    return;
  }
  d[side] = d[side].filter((p) => p !== b);
  if (side === "parameters")
    for (const g of [doc.root, ...doc.definitions.map((x) => x.graph)])
      for (const n of g.nodes)
        if (n.type === key && Object.hasOwn(n.values, b.id))
          throw Error("Reset instance overrides before hiding this parameter");
}

export function connect(g: Scene, c: Cable) {
  g.cables = g.cables.filter((old) => !same(old.to, c.to));
  g.cables.push(c);
}
