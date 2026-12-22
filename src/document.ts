import { localize } from "./compositionLibrary.js";
import {
  definition,
  find,
  instantiate,
  rebind,
  type Scene,
  type Project,
  type Block,
} from "@werft/poster-engine";
import {
  extract,
  expand,
  same,
  type Cable,
  type Endpoint,
  type Binding,
  type Point,
} from "@werft/graph-web/compositions";
export const uid = () => crypto.randomUUID();
export function block(
  type: string,
  position: Point,
  id: string = uid(),
): Block {
  return { id, type, position, values: {} };
}
export function initial(): Project {
  return {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        block("text", { x: 0, y: 152 }, "type"),
        block("palette", { x: 375, y: 0 }, "colors"),
        block("waves", { x: 375, y: 265 }, "wave"),
        block("print", { x: 735, y: 126 }, "poster"),
      ],
      cables: Object.entries({
        palette: "colors",
        text: "type",
        waves: "wave",
      }).map(([port, node]) => ({
        from: { node, port },
        to: { node: "poster", port },
      })),
    },
  };
}
export function scene(doc: Project, key: string): Scene {
  return key ? definition(doc, key).graph : doc.root;
}
export function remove(g: Scene, ids: string[]) {
  g.cables = g.cables.filter(
    (c) => !ids.includes(c.from.node) && !ids.includes(c.to.node),
  );
  g.nodes = g.nodes.filter((n) => !ids.includes(n.id));
}
export function duplicate(g: Scene, ids: string[]) {
  const map = new Map(ids.map((id) => [id, uid()]));
  const rename = (node: string) => {
    const key = map.get(node);
    if (!key) throw Error("Missing copy");
    return key;
  };
  for (const n of g.nodes.filter((n) => map.has(n.id)))
    g.nodes.push({
      ...structuredClone(n),
      id: rename(n.id),
      position: { x: n.position.x + 45, y: n.position.y + 55 },
    });
  for (const c of g.cables.filter((c) => map.has(c.to.node)))
    g.cables.push({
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
  doc.definitions.push({ id: d, name, graph: inner, ...boundary, parameters });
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
