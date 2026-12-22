import { test } from "node:test";
import assert from "node:assert/strict";
import { graphEngine } from "../dist/index.js";
function node(id, type, values = {}) {
  return { id, type, values, position: { x: 0, y: 0 } };
}
test("independent catalogs resolve their own ports, defaults and type IDs", () => {
  const engine = graphEngine({
    custom_v1: {
      title: "Text",
      category: "Custom",
      inputs: [],
      outputs: [{ id: "out", signal: "string", label: "Result" }],
      controls: [
        { key: "value", kind: "line", initial: "hello", label: "Value" },
      ],
    },
  });
  const input = {
    format: 1,
    definitions: [],
    root: { nodes: [node("node", "custom_v1")], cables: [] },
  };
  const parsed = engine.parse(input);
  assert.deepEqual(engine.values(parsed, parsed.root.nodes[0]), {
    value: "hello",
  });
  const other = graphEngine({});
  assert.throws(() => other.parse(input), /Unknown composition/);
  assert.deepEqual(engine.parse(input), parsed);
});

test("host catalog checks directed assignability and control constraints", () => {
  const output = {
    id: "person",
    label: "Person",
    signal: "App\\Person",
    assignableTo: ["App\\Person", "App\\User"],
  };
  const input = { id: "user", label: "User", signal: "App\\User" };
  const base = {
    category: "Test",
    title: "Test",
    inputs: [],
    outputs: [],
    controls: [],
  };
  const source = {
    ...base,
    outputs: [output],
    controls: [
      {
        kind: "slider",
        key: "scale",
        numeric: "float",
        min: 0,
        max: 1,
        step: 0.1,
        initial: 0.5,
        label: "Scale",
      },
      {
        kind: "dropdown",
        key: "mode",
        options: [{ value: "a", label: "A" }],
        initial: "a",
        label: "Mode",
      },
    ],
  };
  const sink = { ...base, inputs: [input] };
  const engine = graphEngine({ source, sink });
  const data = {
    format: 1,
    definitions: [],
    root: {
      nodes: [
        node("a", "source", { scale: 0.3, mode: "a" }),
        node("b", "sink"),
      ],
      cables: [
        {
          from: { node: "a", port: "person" },
          to: { node: "b", port: "user" },
        },
      ],
    },
  };
  engine.parse(data);
  const api = engine.describe(data);
  assert.equal(
    api.candidates(data.root, data.root.cables[0].from, "output", sink).length,
    1,
  );
  assert.equal(
    api.candidates(data.root, data.root.cables[0].to, "input", source).length,
    1,
  );
  assert.equal(
    api.candidates(data.root, data.root.cables[0].from, "output", {
      ...sink,
      inputs: [{ ...input, signal: "Other" }],
    }).length,
    0,
  );
  for (const values of [{ scale: 0.31 }, { scale: 2 }, { mode: "A" }]) {
    data.root.nodes[0].values = values;
    assert.throws(() => engine.parse(data));
  }
});

test("instances inherit control defaults and expand to isolated addresses", () => {
  const engine = graphEngine({
    format: {
      title: "Format",
      category: "Text",
      inputs: [],
      outputs: [],
      controls: [
        { key: "suffix", label: "Suffix", kind: "text", initial: "." },
      ],
    },
  });
  const raw = {
    format: 1,
    root: {
      nodes: [node("a", "wrapped", { ending: "!" }), node("b", "wrapped")],
      cables: [],
    },
    definitions: [
      {
        id: "wrapped",
        name: "Wrapped",
        graph: { nodes: [node("inner", "format")], cables: [] },
        inputs: [],
        outputs: [],
        parameters: [
          { id: "ending", target: { node: "inner", port: "suffix" } },
        ],
      },
    ],
  };
  const doc = engine.parse(raw);
  const scene = engine.compile(doc);
  assert.deepEqual(
    scene.nodes.map((n) => [n.id, engine.values(doc, n).suffix]),
    [
      ["a/inner", "!"],
      ["b/inner", "."],
    ],
  );
  assert.deepEqual(doc, raw);
  raw.definitions[0].graph.nodes[0].type = "wrapped";
  assert.throws(() => engine.parse(raw), /Recursive composition/);
});
