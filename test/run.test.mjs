import { test } from "node:test";
import assert from "node:assert/strict";
import { graphEngine, parse, execute, readResults } from "../dist/index.js";
import { runner } from "../dist/server.js";
function node(id, type, values = {}) {
  return { id, type, values, position: { x: 0, y: 0 } };
}
const binding = { id: "title", target: { node: "source", port: "title" } };
const cable = (i) => ({
  from: { node: i, port: "label" },
  to: { node: i + "print", port: "text" },
});
const doc = {
  format: 1,
  root: {
    nodes: [
      node("a", "words", { title: "Hello" }),
      node("b", "words"),
      node("aprint", "print"),
      node("bprint", "print"),
    ],
    cables: [cable("a"), cable("b")],
  },
  definitions: [
    {
      id: "words",
      name: "Words",
      graph: { nodes: [node("source", "text")], cables: [] },
      parameters: [binding],
      inputs: [],
      outputs: [{ id: "label", target: { node: "source", port: "text" } }],
    },
  ],
};
test("HTTP runner isolates instance overrides and rejects malformed input", async (t) => {
  const server = runner();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const send = (body) =>
    fetch("http://127.0.0.1:" + server.address().port + "/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const res = await send(doc);
  assert.equal(res.status, 200);
  const out = readResults(await res.json());
  assert.deepEqual(
    out.map((x) => x.poster.text.title),
    ["Hello", "North\nAtlantic"],
  );
  assert.equal((await send({})).status, 400);
  assert.equal((await send("x".repeat(270000))).status, 413);
});
test("reject recursive references, stale bindings, duplicate ids, invalid controls and bad wiring", () => {
  for (const mutate of [
    (d) => {
      d.definitions[0].graph.nodes[0].type = "words";
    },
    (d) => {
      d.definitions[0].parameters[0].target.port = "missing";
    },
    (d) => d.root.nodes.push(d.root.nodes[0]),
    (d) => {
      d.root.nodes[0].values.title = false;
    },
    (d) => {
      d.root.cables[0].to.port = "waves";
    },
    (d) => d.root.cables.push(d.root.cables[0]),
  ]) {
    const draft = structuredClone(doc);
    mutate(draft);
    assert.throws(() => parse(draft));
  }
  assert.throws(() => readResults([{ id: "p", poster: { text: {} } }]));
});
test("nested definition compiles and evaluates separately", () => {
  const nested = structuredClone(doc);
  nested.definitions.push({
    id: "page",
    name: "Page",
    graph: nested.root,
    inputs: [],
    outputs: [],
    parameters: [],
  });
  nested.root = { nodes: [node("main", "page")], cables: [] };
  assert.deepEqual(
    execute(parse(nested)).map((x) => x.id),
    ["main/aprint", "main/bprint"],
  );
});
test("pinned snapshots are executable without a registry and require a valid version", () => {
  const pinned = structuredClone(doc);
  pinned.definitions[0].publication = {
    family: crypto.randomUUID(),
    version: 2,
  };
  assert.deepEqual(execute(parse(pinned)), execute(parse(doc)));
  pinned.definitions[0].publication.version = 0;
  assert.throws(() => parse(pinned));
});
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
  assert.throws(() => parse(input), /Unknown composition/);
  assert.throws(() => engine.parse(doc), /Unknown composition/);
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
