import { evaluate } from "./data.js";
import {
  type Scene,
  type Block,
  graphEngine,
  find,
  type Project,
  type Values,
} from "@maduser/aldente/graph";
import { catalog, type Signal } from "./catalog.js";
export { catalog, schemes } from "./catalog.js";

const engine = graphEngine(catalog);
export const { parse } = engine;
const { compile, describe } = engine;
export type Poster = Partial<Record<Signal, Values>>;
export function execute(doc: Project) {
  return artwork(compile(doc), describe(doc).values);
}
function artwork(g: Scene, values: (n: Block) => Values) {
  return g.nodes
    .filter((n) => n.type === "print")
    .map((n) => {
      const poster: Poster = {};
      for (const c of g.cables)
        if (c.to.node === n.id) {
          const source = find(g, c.from.node);
          poster[source.type as Signal] = values(source);
        }
      return { id: n.id, poster };
    });
}
// Only the inexpensive artwork preview runs while dragging controls.
// Explicit runs evaluate the entire document in the browser worker.
export function run(doc: Project) {
  const graph = compile(doc);
  const { values } = describe(doc);
  for (const cable of graph.cables) {
    if (
      find(graph, cable.to.node).type === "print" &&
      find(graph, cable.from.node).type === "for_each_v1"
    )
      throw Error(
        "Print preview needs a poster layer. Use JSON encode to inspect a collection.",
      );
  }
  const results = [...artwork(graph, values), ...evaluate(graph, values)];
  if (!results.length)
    throw Error("Add a Print preview or Output text node before running.");
  return results;
}
