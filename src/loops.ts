import { find, type Block, type Scene } from "@werft/graph-model";
import { block } from "./blocks.js";

export const sendType = "loop_send_v1";
export const returnType = "loop_return_v1";
export const yieldType = "loop_yield_v1";

export function addLoop(graph: Scene, send: Block, gap: number) {
  const { x, y } = send.position;
  const emit = block(yieldType, { x: x + gap, y });
  const end = block(returnType, { x: x + 2 * gap, y });
  graph.nodes.push(emit, end);
  graph.cables.push(
    {
      from: { node: send.id, port: "item" },
      to: { node: emit.id, port: "value" },
    },
    {
      from: { node: emit.id, port: "batch" },
      to: { node: end.id, port: "batch" },
    },
  );
  return [send.id, emit.id, end.id];
}

// Walk the visible graph only. Nested compositions move as a single card.
// Stop at the matching Return and include branches that end in a side effect.
function region(graph: Scene, send: string) {
  const depths = new Map<string, number>();
  function visit(id: string, depth: number) {
    if ((depths.get(id) ?? -1) >= depth) return;
    depths.set(id, depth);
    const type = find(graph, id).type;
    const next =
      type === sendType ? depth + 1 : type === returnType ? depth - 1 : depth;
    if (next > 0)
      for (const wire of graph.cables)
        if (wire.from.node === id) visit(wire.to.node, next);
  }
  visit(send, 0);
  const ends = graph.nodes.filter(
    (n) => n.type === returnType && depths.get(n.id) === 1,
  );
  const end = ends.length === 1 ? ends[0] : undefined;
  if (end)
    return {
      end: end.id,
      ids: graph.nodes.filter((n) => depths.has(n.id)).map((n) => n.id),
    };
}

export function loopMembers(graph: Scene, send: string) {
  const loop = region(graph, send);
  if (!loop)
    throw Error(
      "Connect this Send to one Return through Yield or No yield first.",
    );
  return loop.ids;
}

export function isLoop(graph: Scene) {
  return (
    graph.nodes.some((n) => n.type === sendType) &&
    graph.nodes.some((n) => n.type === returnType)
  );
}

// Expose just the outer pair. An inner Return belongs to its parent iteration.
export function loopPorts(graph: Scene) {
  const send = graph.nodes.find(
    (n) =>
      n.type === sendType &&
      !graph.cables.some(
        (c) => c.to.node === n.id && c.to.port === "collection",
      ),
  );
  if (!send) return [];
  const loop = region(graph, send.id);
  if (!loop || loop.ids.length !== graph.nodes.length) return [];
  return [
    { side: "inputs" as const, target: { node: send.id, port: "collection" } },
    { side: "outputs" as const, target: { node: loop.end, port: "results" } },
    { side: "outputs" as const, target: { node: loop.end, port: "count" } },
  ];
}
