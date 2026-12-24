import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, execute, posterNodes, posterSignals } from "../dist/index.js";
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
test("isolate instance overrides and reject malformed input", () => {
  const out = execute(parse(doc));
  assert.deepEqual(
    out.map((x) => x.poster.text.title),
    ["Hello", "North\nAtlantic"],
  );
  assert.throws(() => parse({}));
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
function listWorkflow(json) {
  const link = (from, port, to, input) => ({
    from: { node: from, port },
    to: { node: to, port: input },
  });
  return parse({
    format: 1,
    definitions: [],
    root: {
      nodes: [
        node("start", "decode_list", { json }),
        node("loop", "for_each_v1"),
        node("size", "length_v1"),
        node("end", "encode_list", { pretty: false }),
        node("out", "output_text_v1"),
      ],
      cables: [
        link("start", "result", "loop", "collection"),
        link("loop", "send", "size", "text"),
        link("size", "result", "loop", "return"),
        link("loop", "results", "end", "items"),
        link("end", "result", "out", "text"),
      ],
    },
  });
}
import { createRuntime } from "@maduser/aldente/runtime";
const runtime = createRuntime(posterNodes, posterSignals);
async function run(doc) {
  const out = [];
  await runtime.run(doc, (e) => {
    out.push(e);
  });
  return out;
}
test("a loop collects a typed result for each item, including empty lists", async () => {
  assert.equal(
    (await run(listWorkflow('["A","Sea","🌊"]')))[0].value,
    "[1,3,1]",
  );
  assert.equal((await run(listWorkflow("[]")))[0].value, "[]");
});
test("reject invalid or oversized string collections", async () => {
  for (const input of ["{}", "[false]", JSON.stringify(Array(501).fill("x"))])
    await assert.rejects(run(listWorkflow(input)), /500 strings/);
});
