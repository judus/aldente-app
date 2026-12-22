import { test } from "node:test";
import assert from "node:assert/strict";
import { extract, expand } from "../dist/compositions.js";
const item = (id, x = 0) => ({ id, position: { x, y: 3 } });
const edge = (a, b) => ({
  from: { node: a, port: "out" },
  to: { node: b, port: "in" },
});
const graph = {
  nodes: ["a", "b", "c", "d", "e"].map(item),
  cables: [edge("a", "b"), edge("b", "c"), edge("c", "d"), edge("c", "e")],
};
test("cut preserves fanout, nested references and round trips with fresh ids", () => {
  const cut = extract(graph, new Set(["b", "c"]), item("x"), {
    inputs: [],
    outputs: [{ id: "public", target: { node: "b", port: "out" } }],
  });
  assert.equal(cut.boundary.outputs.length, 2);
  assert.equal(cut.outer.cables.length, 3);
  assert.deepEqual(cut.outer.cables[1].from, cut.outer.cables[2].from);
  const result = expand(
    cut.outer,
    "x",
    cut.inner,
    cut.boundary,
    (n) => n.id + "2",
  );
  assert.deepEqual(
    result.resolve(cut.updated.outputs[0].target, cut.boundary.outputs),
    { node: "b2", port: "out" },
  );
  assert.deepEqual(result.graph.cables, [
    edge("a", "b2"),
    edge("c2", "d"),
    edge("c2", "e"),
    edge("b2", "c2"),
  ]);
  assert.equal(graph.nodes.length, 5);
  assert.throws(() =>
    expand(cut.outer, "x", cut.inner, cut.boundary, () => "a"),
  );
});
test("reject stale selection", () =>
  assert.throws(() => extract(graph, new Set(["z"]), item("x"))));
