import {
  target,
  type Binding,
  type Endpoint,
  type Cable,
} from "@maduser/aldente-app/compositions";
import type { Project, Scene, Block, Definition } from "./schema.js";
/** A loop's per-item path and its completion are distinct dependency vertices. */
export function loopLink({ from, to }: Cable, loops: ReadonlySet<string>) {
  return {
    feedback: loops.has(to.node) && to.port === "return",
    completion:
      loops.has(from.node) && ["results", "resultCount"].includes(from.port),
    perItem:
      loops.has(from.node) && ["send", "index", "count"].includes(from.port),
  };
}
export function need<T>(v: T | undefined, message: string): T {
  if (v === undefined) throw Error(message);
  return v;
}
export function find(g: Scene, key: string) {
  return need(
    g.nodes.find((n) => n.id === key),
    "Unknown node",
  );
}
export function definition(doc: Project, type: string) {
  return need(
    doc.definitions.find((d) => d.id === type),
    "Unknown composition or node “" +
      type +
      "”. Install its definition before opening this workflow.",
  );
}
export function instantiate(d: Definition, instance: Block) {
  const nodes = d.graph.nodes.map((n) => ({ ...n, values: { ...n.values } }));
  for (const [key, value] of Object.entries(instance.values)) {
    const e = target(d.parameters, key);
    need(
      nodes.find((n) => n.id === e.node),
      "Missing parameter node",
    ).values[e.port] = value;
  }
  return { nodes, cables: d.graph.cables };
}
export function rebind(list: Binding[], change: (e: Endpoint) => Endpoint) {
  return list.map((b) => ({ ...b, target: change(b.target) }));
}
