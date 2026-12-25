import { test } from "node:test";
import assert from "node:assert/strict";
import { executionSnapshot } from "../lib/execution/snapshot.js";

const scene = {
  nodes: [
    {
      id: "a",
      type: "text_v1",
      position: { x: 0, y: 0 },
      values: { text: "Hello" },
    },
    {
      id: "b",
      type: "preview_text_v1",
      position: { x: 300, y: 0 },
      values: {},
    },
  ],
  cables: [
    { from: { node: "a", port: "result" }, to: { node: "b", port: "text" } },
  ],
};
const project = {
  format: 1,
  root: scene,
  definitions: [
    {
      id: "inner",
      name: "Review",
      graph: structuredClone(scene),
      inputs: [],
      parameters: [],
      outputs: [],
    },
  ],
};

test("layout edits leave the queue snapshot intact in root and composed scenes", () => {
  const doc = structuredClone(project);
  for (const graph of [doc.root, doc.definitions[0].graph]) {
    Object.assign(graph.nodes[1], {
      title: "Preview",
      position: { x: 280, y: 90 },
      size: { width: 450, height: 370 },
      collapsed: true,
      tint: "#ef1234",
    });
    graph.annotations = [
      {
        kind: "note",
        id: "memo",
        text: "check",
        position: { x: 0, y: 0 },
        tint: "#fedcba",
      },
    ];
    graph.cables[0].waypoints = [{ x: 42, y: 25 }];
  }
  assert.equal(executionSnapshot(doc), executionSnapshot(project));
});

test("changes to signals, wiring, routing and interfaces invalidate the trace", () => {
  for (const change of [
    (d) => (d.root.nodes[0].values.text = "Bye"),
    (d) => (d.root.nodes[0].type = "custom_v1"),
    (d) => (d.root.nodes[1].asType = "string"),
    (d) => (d.root.nodes[1].onError = true),
    (d) =>
      (d.root.nodes[1].routes = [{ id: "yes", label: "Yes", value: "ok" }]),
    (d) => (d.root.cables[0].to.port = "other"),
    (d) => (d.definitions[0].name = "Other review"),
    (d) => (d.definitions[0].graph.nodes[0].values.text = "Bye"),
    (d) =>
      d.definitions[0].outputs.push({
        id: "out",
        target: { node: "a", port: "result" },
      }),
    (d) =>
      (d.interface = {
        inputs: [],
        parameters: [],
        outputs: [{ id: "out", target: { node: "a", port: "result" } }],
      }),
  ]) {
    const doc = structuredClone(project);
    change(doc);
    assert.notEqual(
      executionSnapshot(doc),
      executionSnapshot(project),
      String(change),
    );
  }
});
