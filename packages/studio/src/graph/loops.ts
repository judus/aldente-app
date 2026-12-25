import { loopLink, type Scene } from "@maduser/aldente-app/graph";

export const loopType = "for_each_v1";
export function loopIds(graph: Scene) {
  return new Set(
    graph.nodes.filter((n) => n.type === loopType).map((n) => n.id),
  );
}

// Follow per-item paths, including terminal effects and nested loop results.
// A return wire closes its own scope and never adds an enclosing loop.
export function loopMembers(graph: Scene, loop: string) {
  const loops = loopIds(graph);
  const members = new Set<string>();
  function visit(id: string) {
    if (members.has(id)) return;
    members.add(id);
    for (const c of graph.cables) {
      if (c.from.node !== id) continue;
      const link = loopLink(c, loops);
      if (link.feedback || (id === loop && !link.perItem)) continue;
      visit(c.to.node);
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
