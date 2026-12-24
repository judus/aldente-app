import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  guideMove,
  defaultLayout,
  resizeAxis,
} from "../dist/layout/layout.js";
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
test("a copy can align with its stationary original", () => {
  const moved = new Map([["a", { x: 3, y: 120 }]]);
  const options = { ...defaultLayout, snap: true, snapTarget: "guides" };
  const drag = (copy) => guideMove(moved, [boxes[0]], "a", options, 1, copy);
  assert.equal(drag(true).positions.get("a").x, 0);
  assert.equal(drag(false).positions.get("a").x, 3);
});
test("the global switch gates grid and guide snapping while preserving group offsets", () => {
  const moved = new Map([
    ["b", { x: 121, y: 34 }],
    ["c", { x: 271, y: 34 }],
  ]);
  const drag = (zoom, options) =>
    guideMove(moved, boxes, "b", { ...defaultLayout, ...options }, zoom);
  const magnetic = { snap: true, snapTarget: "guides" };
  assert.deepEqual(drag(1, { ...magnetic, snap: false }).positions, moved);
  assert.equal(drag(1, magnetic).positions.get("c").y, 38);
  assert.equal(drag(1, magnetic).guides[0].socket, true);
  assert.equal(drag(2, magnetic).guides.length, 0);
  assert.equal(drag(1, { ...magnetic, guides: false }).guides.length, 0);
  assert.equal(
    drag(1, { ...magnetic, guides: false }).positions.get("b").y,
    38,
  );
  assert.deepEqual(drag(1, { snap: true }).positions.get("c"), {
    x: 270,
    y: 40,
  });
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

import { layered } from "../dist/layout/layered.js";
test("layered geometry reserves nested bands, preserves obstacles and repeats exactly", () => {
  const boxes = [
    "source",
    "loop",
    "out",
    "child",
    "body",
    "sideEffect",
    "isolated",
    "fixed",
  ].map((id, i) => ({ ...box(id, 0, 130 + i * 5), height: 60 + i * 6 }));
  const links = [
    ["source", "loop"],
    ["loop", "out"],
    ["loop", "child", true],
    ["child", "body", true],
    ["child", "sideEffect"],
  ].map(([from, to, branch = false]) => ({ from, to, branch, order: 0 }));
  const moving = new Set(boxes.slice(0, -1).map((b) => b.id));
  for (const vertical of [false, true]) {
    const plan = (b) => layered(b, links, moving, { vertical, gap: 80 });
    const positions = plan(boxes);
    assert.equal(positions.has("fixed"), false);
    const final = boxes.map((b) => ({ ...b, ...positions.get(b.id) }));
    assert.deepEqual(plan(final), positions);
    const axis = vertical ? "x" : "y";
    assert.ok(positions.get("child")[axis] > positions.get("loop")[axis]);
    assert.ok(positions.get("body")[axis] > positions.get("child")[axis]);
    for (const [i, a] of final.entries())
      for (const b of final.slice(i + 1))
        assert.ok(
          a.x + a.width <= b.x ||
            a.y + a.height <= b.y ||
            b.x + b.width <= a.x ||
            b.y + b.height <= a.y,
        );
  }
});
