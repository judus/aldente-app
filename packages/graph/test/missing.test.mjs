import { test } from "node:test";
import assert from "node:assert/strict";
import { graphEngine, missingNodes } from "../dist/index.js";

const text = {
  title: "Text",
  category: "Text",
  inputs: [],
  outputs: [{ id: "result", label: "Result", signal: "string" }],
  controls: [
    { kind: "line", key: "text", label: "Text", initial: "", maxLength: 80 },
  ],
};
const node = (id, type, values = {}) => ({
  id,
  type,
  values,
  position: { x: 45, y: 64 },
});
const bind = (id, port) => ({ id, target: { node: "a", port } });
function composition(id, child) {
  return {
    id,
    name: id,
    graph: { nodes: [node("a", child)], cables: [] },
    inputs: [],
    outputs: [bind("result", "result")],
    parameters: [bind("text", "text")],
  };
}
test("nested missing leaves preserve bindings and overrides until the implementation is installed", () => {
  const catalog = {};
  const editing = graphEngine(catalog, "editing");
  const doc = {
    format: 1,
    root: { nodes: [node("a", "outer", { text: "Ada" })], cables: [] },
    interface: {
      parameters: [bind("who", "text")],
      outputs: [bind("answer", "result")],
      inputs: [],
    },
    definitions: [
      composition("outer", "inner"),
      {
        ...composition("inner", "custom_v1"),
        publication: { family: crypto.randomUUID(), version: 3 },
      },
    ],
  };
  const copy = editing.parse(structuredClone(doc));
  assert.deepEqual(copy, doc);
  const { missing, affected } = missingNodes(catalog, copy);
  assert.deepEqual([...missing], ["custom_v1"]);
  assert.deepEqual([...affected], ["custom_v1", "inner", "outer"]);
  assert.deepEqual(editing.describe(copy).spec("outer").unresolvedParameters, [
    "text",
  ]);
  assert.throws(() => editing.compile(copy), /custom_v1/);
  assert.throws(() => graphEngine(catalog).parse(copy), /custom_v1/);
  catalog.custom_v1 = text;
  assert.equal(missingNodes(catalog, copy).missing.size, 0);
  assert.deepEqual(editing.compile(copy).nodes[0].values, { text: "Ada" });
});
test("an explicit interface selection can depend on a missing producer through a composition", () => {
  const socket = { id: "result", label: "Result", signal: "$T" };
  const editor = graphEngine(
    {
      route: {
        ...text,
        inputs: [{ ...socket, id: "value" }],
        outputs: [socket],
        controls: [],
      },
    },
    "editing",
  );
  const def = composition("branch", "route");
  def.inputs = [bind("value", "value")];
  def.parameters = [];
  const doc = {
    format: 1,
    definitions: [def],
    root: {
      nodes: [
        node("src", "person_v1"),
        node("mid", "branch"),
        { ...node("end", "route"), asType: "UserInterface" },
      ],
      cables: [
        ["src", "mid"],
        ["mid", "end"],
      ].map(([from, to]) => ({
        from: { node: from, port: "result" },
        to: { node: to, port: "value" },
      })),
    },
  };
  assert.deepEqual(editor.parse(doc), doc);
  assert.throws(() => editor.compile(doc), /person_v1/);
});
test("unknown types derive sockets per instance without changing the file or accepting broken wiring", () => {
  const editor = graphEngine({ text }, "editing");
  const a = node("a", "absent_v1", { x: 3 });
  a.onError = true;
  a.asType = "int";
  a.routes = [{ id: "first", label: "Yes", value: "yes" }];
  const b = node("b", "absent_v1");
  const cable = {
    from: { node: "a", port: "first" },
    to: { node: "b", port: "in" },
  };
  const doc = {
    format: 1,
    definitions: [],
    root: { nodes: [a, b, node("c", "text")], cables: [cable] },
  };
  const parsed = editor.parse(structuredClone(doc));
  const { instance } = editor.describe(parsed);
  const one = instance(parsed.root, parsed.root.nodes[0]);
  assert.equal(one.outputs[0].id, "first");
  assert.equal(one.inputs.length, 0);
  assert.equal(instance(parsed.root, parsed.root.nodes[1]).inputs[0].id, "in");
  assert.deepEqual(parsed, doc);
  const reject = (change, reason) => {
    const copy = structuredClone(doc);
    change(copy.root);
    assert.throws(() => editor.parse(copy), reason);
  };
  reject((g) => g.cables.push(cable), /already connected/);
  reject((g) => (g.cables[0].from.node = "unknown"), /Unknown node/);
  reject((g) => (g.cables[0].from.node = "c"), /Missing outputs port/);
  reject((g) => (g.nodes[2].values.text = 2), /Invalid Text/);
  reject((g) => (g.nodes[0].source = "code"), /Invalid workflow/);
  reject((g) => g.cables.push({ from: cable.to, to: cable.from }), /Circular/);
});
