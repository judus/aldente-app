import { find, type Scene } from "@werft/graph-model";

export const loopType = "for_each_v1";

// Follow per-item paths, including terminal effects and nested loop results.
// A return wire closes its own scope and never adds an enclosing loop.
export function loopMembers(graph: Scene, loop: string) {
  const members = new Set<string>();
  function visit(id: string) {
    if (members.has(id)) return;
    members.add(id);
    for (const { from, to } of graph.cables) {
      if (from.node !== id) continue;
      if (id === loop && !["send", "index", "count"].includes(from.port))
        continue;
      if (to.port === "return" && find(graph, to.node).type === loopType)
        continue;
      visit(to.node);
    }
  }
  visit(loop);
  return graph.nodes.filter((n) => members.has(n.id)).map((n) => n.id);
}

export function isLoop(graph: Scene) {
  return graph.nodes.some((n) => n.type === loopType);
}

export function loopPorts(graph: Scene) {
  const send = graph.nodes.find(
    (n) =>
      n.type === loopType &&
      !graph.cables.some(
        (c) => c.to.node === n.id && c.to.port === "collection",
      ),
  );
  if (!send) return [];
  if (loopMembers(graph, send.id).length !== graph.nodes.length) return [];
  return [
    { side: "inputs" as const, target: { node: send.id, port: "collection" } },
    { side: "outputs" as const, target: { node: send.id, port: "results" } },
    {
      side: "outputs" as const,
      target: { node: send.id, port: "resultCount" },
    },
  ];
}
