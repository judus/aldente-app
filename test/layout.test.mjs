import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  guideMove,
  defaultLayout,
  resizeAxis,
} from "../dist/layout.js";
import { extract, expand } from "../dist/compositions.js";
const box = (id, x, width) => ({
  id,
  x,
  width,
  height: 100,
  y: 10,
  inputs: [24],
  outputs: [52],
});
const boxes = [box("a", 0, 100), box("b", 120, 50), box("c", 270, 150)];
test("arrange uses measured edges and distributes gaps between unequal widths", () => {
  assert.equal(arrange(boxes, "horizontal").get("b").x, 160);
  assert.equal(arrange(boxes, "center").get("a").x, 160);
  assert.equal(arrange(boxes, "right").get("a").x, 320);
  assert.equal(arrange(boxes, "top").size, 0);
  assert.equal(arrange(boxes.slice(0, 2), "horizontal").size, 0);
});
test("magnetic socket guides respect zoom, grid priority and group offsets", () => {
  const moved = new Map([
    ["b", { x: 121, y: 34 }],
    ["c", { x: 271, y: 34 }],
  ]);
  const drag = (zoom, snap) =>
    guideMove(moved, boxes, "b", { ...defaultLayout, snap }, zoom);
  assert.equal(drag(1, false).positions.get("c").y, 38);
  assert.equal(drag(1, false).guides[0].socket, true);
  assert.equal(drag(2, false).guides.length, 0);
  assert.deepEqual(drag(1, true).positions.get("c"), { x: 270, y: 40 });
});
test("composition extraction and expansion keep crossing routes and offset internal points", () => {
  const cable = (a, b) => ({
    from: { node: a, port: "out" },
    to: { node: b, port: "input" },
    waypoints: [{ x: 200, y: 70 }],
  });
  const graph = {
    nodes: boxes.map((b) => ({ id: b.id, position: { x: b.x, y: b.y } })),
    cables: [cable("a", "b"), cable("b", "c")],
  };
  const cut = extract(graph, new Set(["b", "c"]), {
    id: "unit",
    position: { x: 130, y: 55 },
  });
  const { graph: unpacked } = expand(
    cut.outer,
    "unit",
    cut.inner,
    cut.boundary,
    (n) => n.id,
  );
  assert.deepEqual(unpacked.cables[0], graph.cables[0]);
  assert.deepEqual(unpacked.cables[1].waypoints, [{ x: 210, y: 115 }]);
});

test("snap either edge to grid coordinates and respect the minimum size", () => {
  assert.deepEqual(resizeAxis(13, 300, 32, false, 100, 20), {
    origin: 13,
    extent: 327,
  });
  assert.deepEqual(resizeAxis(13, 300, 32, true, 100, 20), {
    origin: 40,
    extent: 273,
  });
  assert.deepEqual(resizeAxis(13, 300, 500, true, 100, 0), {
    origin: 213,
    extent: 100,
  });
});
